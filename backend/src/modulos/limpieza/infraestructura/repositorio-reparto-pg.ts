import type { Fecha, Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { SemaforoPorLlave } from '../../../compartido/infraestructura/concurrencia/semaforo-por-llave';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { EstadosParaLimpieza } from '../../habitaciones';
import type { OcupacionDelDia } from '../../reservas';
import type {
  CambiosReparto,
  CambiosTarea,
  DiaDeLimpieza,
  RepositorioReparto,
  TableroDeLimpieza,
  TareaRetenida,
} from '../aplicacion/puertos/reparto';
import type { ErrorLimpieza } from '../dominio/errores-limpieza';

/** Cuántas marcas de una sede van a la vez. Aparte de los repartos: quien limpia no le quita el turno a quien reparte. */
const MARCAS_POR_SEDE = { maximo: 3, enEspera: 100, esperaMs: 3_000 };

/** El reparto en PostgreSQL, con gesthor_app y RLS. El estado y las noches vendidas los dan sus módulos (ADR-0025). */
export class RepositorioRepartoPg implements RepositorioReparto {
  /** Primero este turno y después los candados de las habitaciones: nunca al revés. */
  private readonly escrituras: EscriturasPorSede;
  private readonly marcas = new SemaforoPorLlave(MARCAS_POR_SEDE);

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly estados: EstadosParaLimpieza,
    private readonly ocupacion: OcupacionDelDia,
  ) {
    this.escrituras = new EscriturasPorSede(ejecutor, 'limpieza');
  }

  leer(contexto: ContextoEmpresa, dia: Fecha): Promise<TableroDeLimpieza> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => ({
      ...(await this.estados.tablero(compartir(tx))),
      ocupacion: await this.ocupacion.leer(compartir(tx), dia),
      asignaciones: await asignacionesDe(tx, dia),
    }));
  }

  cambiarTarea<T>(
    contexto: ContextoEmpresa,
    dia: Fecha,
    habitacionId: string,
    trabajo: (
      cambios: CambiosTarea,
      tarea: TareaRetenida | null,
    ) => Promise<Resultado<T, ErrorLimpieza>>,
  ): Promise<Resultado<T, ErrorLimpieza>> {
    return this.marcas.ejecutar(`${contexto.empresaId}:${contexto.sedeActivaId}`, () =>
      this.ejecutor.ejecutar(contexto, async (tx) => {
        const [habitacion] = await this.estados.retener(compartir(tx), [habitacionId]);
        // Después del candado: si la acaban de repartir, ya se ve de quién es.
        const de = habitacion && (await asignacionesDe(tx, dia, habitacionId)).get(habitacionId);
        return trabajo(
          this.cambiosEn(tx),
          habitacion ? { ...habitacion, miembroId: de ?? null } : null,
        );
      }),
    );
  }

  private cambiosEn(tx: Transaccion): CambiosTarea {
    return {
      marcar: (ids, estado, cambioId) => this.estados.guardar(compartir(tx), ids, estado, cambioId),
      registrar: (eventos) => registrarEventos(tx, eventos),
    };
  }

  cambiar<T>(
    contexto: ContextoEmpresa,
    dia: Fecha,
    ids: readonly string[],
    trabajo: (cambios: CambiosReparto, dia: DiaDeLimpieza) => Promise<Resultado<T, ErrorLimpieza>>,
  ): Promise<Resultado<T, ErrorLimpieza>> {
    return this.escrituras.ejecutar(contexto, async (tx) => {
      const abierta = compartir(tx);
      const habitaciones = await this.estados.retener(abierta, ids);
      return trabajo(
        {
          ...this.cambiosEn(tx),
          asignar: (cambios) => asignar(tx, dia, cambios),
        },
        {
          habitaciones,
          ocupacion: await this.ocupacion.leer(abierta, dia),
          asignaciones: await asignacionesDe(tx, dia),
        },
      );
    });
  }
}

async function asignacionesDe(
  tx: Transaccion,
  dia: Fecha,
  habitacionId?: string,
): Promise<ReadonlyMap<string, string | null>> {
  const { rows } = await tx.execute<{ habitacionId: string; miembroId: string | null }>(sql`
    SELECT habitacion_id AS "habitacionId", miembro_id AS "miembroId"
      FROM asignaciones_limpieza WHERE ${EN_SEDE} AND fecha = ${dia}
      ${habitacionId ? sql`AND habitacion_id = ${habitacionId}` : sql``}`);
  return new Map(rows.map((a) => [a.habitacionId, a.miembroId]));
}

async function asignar(
  tx: Transaccion,
  dia: Fecha,
  cambios: Parameters<CambiosReparto['asignar']>[0],
): Promise<void> {
  const habitaciones = `{${cambios.map((c) => c.habitacionId).join(',')}}`;
  const miembros = `{${cambios.map((c) => c.miembroId ?? 'NULL').join(',')}}`;
  await tx.execute(sql`
    INSERT INTO asignaciones_limpieza (empresa_id, sede_id, fecha, habitacion_id, miembro_id)
    SELECT ${LLAVE_SEDE}, ${dia}::date, c.habitacion_id, c.miembro_id
      FROM unnest(${habitaciones}::uuid[], ${miembros}::uuid[]) AS c (habitacion_id, miembro_id)
    ON CONFLICT ON CONSTRAINT asignaciones_limpieza_pkey DO UPDATE SET miembro_id = excluded.miembro_id`);
}
