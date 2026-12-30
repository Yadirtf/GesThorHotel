import { fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CuentasParaElCierre } from '../../folios';
import type { HabitacionesVendibles } from '../../habitaciones';
import type { PendientesDelDia } from '../../reservas';
import { reunirPendientes } from '../aplicacion/reunir-pendientes';
import type {
  CambiosDelCierre,
  Pendientes,
  RepositorioCierres,
} from '../aplicacion/puertos/cierres';
import type { DiasPorCerrar } from '../dominio/dias-por-cerrar';
import { type ErrorCierre, errorCierre } from '../dominio/errores-cierre';

const MAXIMO_RESERVAS = 100;
const MAXIMO_CAJAS = 20;

/** Los días cerrados en PostgreSQL, con gesthor_app y RLS. Lo pendiente lo dan los dueños de cada dato (ADR-0042). */
export class RepositorioCierresPg implements RepositorioCierres {
  /** Primero este turno y después el de las reservas: nunca al revés. */
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly reservas: PendientesDelDia,
    private readonly cuentas: CuentasParaElCierre,
    private readonly habitaciones: HabitacionesVendibles,
  ) {
    this.escrituras = new EscriturasPorSede(ejecutor, 'cierre-dia');
  }

  leer(contexto: ContextoEmpresa, ahora: Date, hastaDe: (ultimo: Fecha | null) => Fecha) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const ultimo = await ultimoCerrado(tx);
      return { ultimo, pendientes: await this.pendientes(tx, hastaDe(ultimo), ahora) };
    });
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosDelCierre) => Promise<Resultado<T, ErrorCierre>>,
  ): Promise<Resultado<T, ErrorCierre>> {
    try {
      return await this.escrituras.ejecutar(contexto, async (tx) => {
        const abierta = compartir(tx);
        await this.reservas.retener(abierta, contexto);
        return trabajo({
          ultimo: await ultimoCerrado(tx),
          conSenales: (ids) => this.conSenales(tx, ids),
          marcarNoLlegaron: (marcas, hasta, ahora) =>
            this.reservas.marcarNoLlegaron(abierta, marcas, hasta, ahora),
          yaMarcadas: (ids) => this.reservas.yaMarcadas(abierta, ids),
          cerrar: (dias) => this.cerrar(tx, dias),
          registrar: (evento) => registrarEventos(tx, [evento]),
        });
      });
    } catch (causa) {
      if (aunNoTermina(causa)) return fallo(errorCierre('cierre.nada_por_cerrar'));
      throw causa;
    }
  }

  private async pendientes(tx: Transaccion, hasta: Fecha, ahora: Date): Promise<Pendientes> {
    const abierta = compartir(tx);
    const { llegadas, salidas } = await this.reservas.leer(abierta, hasta, ahora, MAXIMO_RESERVAS);
    return reunirPendientes({
      ...{ llegadas, salidas },
      conSenales: await this.conSenales(
        tx,
        llegadas.primeras.map((l) => l.reservaId),
      ),
      cajas: await this.cuentas.cajasSinCerrar(abierta, hasta, MAXIMO_CAJAS),
      numeros: await this.numeros(tx, llegadas.cuantas + salidas.cuantas > 0),
    });
  }

  /** Un consumo, un pago desde que debía entrar, o un check-in que se deshizo. */
  private async conSenales(tx: Transaccion, ids: readonly string[]): Promise<ReadonlySet<string>> {
    const rastros = await this.reservas.rastros(compartir(tx), ids);
    const deshechas = rastros.filter((r) => r.llegadaDeshecha).map((r) => r.reservaId);
    return new Set([...deshechas, ...(await this.cuentas.conSenales(compartir(tx), rastros))]);
  }

  private async numeros(
    tx: Transaccion,
    hacenFalta: boolean,
  ): Promise<ReadonlyMap<string, string>> {
    if (!hacenFalta) return new Map();
    const { habitaciones } = await this.habitaciones.plano(compartir(tx));
    return new Map(habitaciones.map((h) => [h.habitacionId, h.numero]));
  }

  private async cerrar(tx: Transaccion, { desde, hasta }: DiasPorCerrar): Promise<void> {
    const tipos = await this.habitaciones.activas(compartir(tx));
    const activas = tipos.reduce((suma, tipo) => suma + tipo.habitaciones.length, 0);
    // En orden: la base no acepta un día sin el anterior.
    await tx.execute(sql`
      INSERT INTO cierres_dia (empresa_id, sede_id, fecha, habitaciones)
      SELECT ${LLAVE_SEDE}, ${desde}::date + d, ${activas}::int
        FROM generate_series(0, ${hasta}::date - ${desde}::date) AS d ORDER BY d`);
  }
}

/** A las 5:00 en punto, el reloj de la API puede ir un instante adelante del de la base. */
const aunNoTermina = (causa: unknown): boolean =>
  (causa as { cause?: { constraint?: unknown } }).cause?.constraint === 'cerrar_dias_en_orden';

async function ultimoCerrado(tx: Transaccion): Promise<Fecha | null> {
  const { rows } = await tx.execute<{ ultimo: Fecha | null }>(
    sql`SELECT max(fecha)::text AS ultimo FROM cierres_dia WHERE ${EN_SEDE}`,
  );
  return rows[0]?.ultimo ?? null;
}
