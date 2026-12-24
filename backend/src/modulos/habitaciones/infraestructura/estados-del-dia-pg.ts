import type { Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { SemaforoPorLlave } from '../../../compartido/infraestructura/concurrencia/semaforo-por-llave';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type {
  CambiosEstado,
  EstadosDeLaSede,
  HabitacionRetenida,
  RepositorioEstados,
} from '../aplicacion/puertos/estados-del-dia';
import type { ErrorInventario } from '../dominio/errores-inventario';

/** Tres listas en una sentencia, no un LEFT JOIN: con RLS el planificador calcula una fila y compara todas con todas. */
const TABLERO = sql`
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object('pisoId', id, 'nombre', nombre)), '[]')
       FROM pisos WHERE ${EN_SEDE}) AS pisos,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('habitacionId', id, 'numero', numero, 'pisoId', piso_id)), '[]')
       FROM habitaciones WHERE ${EN_SEDE} AND estado = 'activa') AS habitaciones,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('habitacionId', habitacion_id, 'estado', estado)), '[]')
       FROM estados_habitacion WHERE ${EN_SEDE}) AS estados`;

/**
 * Cuántos cambios de una sede van a la vez; los demás esperan sin conexión. Si algo retiene una habitación, los que la
 * esperan no dejan sin conexiones a los otros hoteles.
 */
const TURNOS_POR_SEDE = { maximo: 3, enEspera: 100, esperaMs: 3_000 };

/** El estado del día (#81) con gesthor_app y RLS (ADR-0005, ADR-0018). */
export class EstadosDelDiaPg implements RepositorioEstados {
  private readonly turnos = new SemaforoPorLlave(TURNOS_POR_SEDE);

  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa): Promise<EstadosDeLaSede> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } =
        await tx.execute<{ [K in keyof EstadosDeLaSede]: EstadosDeLaSede[K] }>(TABLERO);
      const [tablero] = rows;
      if (!tablero) throw new Error('El tablero no devolvió su fila');
      return tablero;
    });
  }

  cambiar<T>(
    contexto: ContextoEmpresa,
    habitacionId: string,
    trabajo: (
      cambios: CambiosEstado,
      actual: HabitacionRetenida | null,
    ) => Promise<Resultado<T, ErrorInventario>>,
  ): Promise<Resultado<T, ErrorInventario>> {
    const enLaBase = async (tx: Transaccion) =>
      trabajo(
        {
          guardar: async (estado) => {
            await tx.execute(sql`
              INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado)
              VALUES (${LLAVE_SEDE}, ${habitacionId}, ${estado})
              ON CONFLICT ON CONSTRAINT estados_habitacion_pkey DO UPDATE SET estado = excluded.estado`);
          },
          registrar: (evento) => registrarEventos(tx, [evento]),
        },
        await retener(tx, habitacionId),
      );
    return this.turnos.ejecutar(`${contexto.empresaId}:${contexto.sedeActivaId}`, () =>
      this.ejecutor.ejecutar(contexto, enLaBase),
    );
  }
}

/** El candado va en `habitaciones` porque la fila del estado puede no existir. Una venta (FOR SHARE) lo espera. */
async function retener(tx: Transaccion, habitacionId: string): Promise<HabitacionRetenida | null> {
  const { rows } = await tx.execute<{
    numero: string;
    inventario: HabitacionRetenida['inventario'];
  }>(sql`
    SELECT numero, estado AS inventario FROM habitaciones
     WHERE ${EN_SEDE} AND id = ${habitacionId} FOR NO KEY UPDATE`);
  const [habitacion] = rows;
  if (!habitacion) return null;
  // Después del candado y en otra sentencia: así ve lo que confirmó quien lo tenía.
  const { rows: marcas } = await tx.execute<{
    estado: NonNullable<HabitacionRetenida['estado']>;
    marcadaEn: string | null;
  }>(sql`
    SELECT estado, to_char(marcada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "marcadaEn"
      FROM estados_habitacion WHERE ${EN_SEDE} AND habitacion_id = ${habitacionId}`);
  const { estado = null, marcadaEn = null } = marcas[0] ?? {};
  return { ...habitacion, estado, marcadaEn: marcadaEn === null ? null : new Date(marcadaEn) };
}
