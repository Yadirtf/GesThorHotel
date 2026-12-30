import { type SQL, sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type {
  AnotadoPorCuenta,
  RetencionesAnotadas,
  Senales,
} from '../aplicacion/puertos/informe-caja';
import type { Medio } from '../dominio/movimiento';
import type { Tramo } from '../../../compartido/dominio/periodo-de-informe';
import { dinero } from './deuda-pg';
import { enTurnos } from './leer-turnos-caja';

type FilaPago = Record<string, unknown> & {
  readonly cuentaId: string;
  readonly medio: Medio;
  readonly cobradoHuespedes: string;
  readonly cobradoEmpresas: string;
  readonly devuelto: string;
  readonly anulado: string;
};
type FilaArqueo = Record<string, unknown> & {
  readonly cuentaId: string;
  readonly medio: Medio;
  readonly faltante: string;
  readonly sobrante: string;
};
type FilaRetencion = Record<string, unknown> &
  Omit<RetencionesAnotadas, 'vigente' | 'anulado'> & {
    readonly vigente: string;
    readonly anulado: string;
  };
const EMPRESA = sql`public.app_empresa_id()`;

/** De esas cajas, por persona y medio. Los arqueos van aparte: unirlos repetiría cada pago. */
export async function leerRecaudos(
  tx: Transaccion,
  ids: readonly string[],
): Promise<readonly AnotadoPorCuenta[]> {
  if (ids.length === 0) return [];
  const { rows: pagos } = await tx.execute<FilaPago>(sql`
    SELECT t.abierto_por AS "cuentaId", r.medio,
           coalesce(sum(r.monto) FILTER (WHERE r.huesped AND NOT r.anula AND r.monto > 0), 0)::text AS "cobradoHuespedes",
           coalesce(sum(r.monto) FILTER (WHERE NOT r.huesped AND NOT r.anula), 0)::text AS "cobradoEmpresas",
           coalesce(-sum(r.monto) FILTER (WHERE r.huesped AND NOT r.anula AND r.monto < 0), 0)::text AS devuelto,
           coalesce(sum(r.monto) FILTER (WHERE r.anula), 0)::text AS anulado
      FROM (SELECT turno_id, medio, monto, anula_id IS NOT NULL AS anula, true AS huesped
              FROM movimientos_folio WHERE ${enTurnos(ids)}
             UNION ALL
            SELECT turno_id, medio, monto, anula_id IS NOT NULL, false
              FROM pagos_compania WHERE ${enTurnos(ids)}) r
      JOIN turnos_caja t ON t.empresa_id = ${EMPRESA} AND t.id = r.turno_id
     GROUP BY t.abierto_por, r.medio`);
  const { rows: arqueos } = await tx.execute<FilaArqueo>(sql`
    SELECT t.abierto_por AS "cuentaId", a.medio,
           coalesce(sum(a.esperado - a.contado) FILTER (WHERE a.contado < a.esperado), 0)::text AS faltante,
           coalesce(sum(a.contado - a.esperado) FILTER (WHERE a.contado > a.esperado), 0)::text AS sobrante
      FROM (SELECT turno_id, medio, esperado, contado FROM arqueos_caja WHERE ${enTurnos(ids)}) a
      JOIN turnos_caja t ON t.empresa_id = ${EMPRESA} AND t.id = a.turno_id
     GROUP BY t.abierto_por, a.medio`);
  return [
    ...pagos.map((p) => ({
      ...{ cuentaId: p.cuentaId, medio: p.medio },
      cobradoHuespedes: dinero(p.cobradoHuespedes),
      cobradoEmpresas: dinero(p.cobradoEmpresas),
      ...{ devuelto: dinero(p.devuelto), anulado: dinero(p.anulado) },
    })),
    ...arqueos.map((a) => ({
      ...{ cuentaId: a.cuentaId, medio: a.medio },
      ...{ faltante: dinero(a.faltante), sobrante: dinero(a.sobrante) },
    })),
  ];
}

/**
 * Si quien devolvió, `t.abierto_por`, tenía un pago en pie de esa reserva (ADR-0030). El ya anulado no cuenta. `m` es la devolución. Es una señal
 * para mirar: devolver lo que uno mismo cobró también pasa sin mala intención.
 */
export const DE_QUIEN_COBRO: SQL = sql`EXISTS (
  SELECT 1 FROM movimientos_folio p
    JOIN turnos_caja suya ON suya.empresa_id = p.empresa_id AND suya.id = p.turno_id
   WHERE p.empresa_id = ${EMPRESA} AND p.sede_id = public.app_sede_id() AND p.reserva_id = m.reserva_id
     AND p.tipo = 'pago' AND p.anula_id IS NULL AND p.monto > 0 AND p.registrado_en <= m.registrado_en
     AND suya.abierto_por = t.abierto_por
     AND NOT EXISTS (SELECT 1 FROM movimientos_folio x
                      WHERE x.empresa_id = p.empresa_id AND x.anula_id = p.id AND x.registrado_en <= m.registrado_en))`;
/** También las que después se anularon; `m` es el movimiento. */
export const ES_DEVOLUCION: SQL = sql`m.tipo = 'pago' AND m.anula_id IS NULL AND m.monto < 0`;
export const YA_ANULADA: SQL = sql`EXISTS (
  SELECT 1 FROM movimientos_folio d WHERE d.empresa_id = ${EMPRESA} AND d.anula_id = m.id)`;

/** Las de esas cajas, de una sola vez. */
export async function leerSenales(
  tx: Transaccion,
  ids: readonly string[],
): Promise<ReadonlyMap<string, Senales>> {
  if (ids.length === 0) return new Map();
  // Primero las devoluciones y después, una por una, si es señal: con estadísticas viejas, un join recorrería la tabla entera.
  const { rows } = await tx.execute<Record<string, unknown> & Senales & { turnoId: string }>(sql`
    WITH devueltas AS MATERIALIZED (
      SELECT id, reserva_id, turno_id, registrado_en FROM movimientos_folio m WHERE ${enTurnos(ids)} AND ${ES_DEVOLUCION})
    SELECT turno_id AS "turnoId", count(*) FILTER (WHERE senal)::int AS "devolucionesDeQuienCobro",
           count(*) FILTER (WHERE anula)::int AS anulaciones
      FROM (SELECT m.turno_id, NOT ${YA_ANULADA} AND ${DE_QUIEN_COBRO} AS senal, false AS anula
              FROM devueltas m JOIN turnos_caja t ON t.empresa_id = ${EMPRESA} AND t.id = m.turno_id
             UNION ALL
            SELECT turno_id, false, true FROM movimientos_folio WHERE ${enTurnos(ids)} AND anula_id IS NOT NULL
             UNION ALL
            SELECT turno_id, false, true FROM pagos_compania WHERE ${enTurnos(ids)} AND anula_id IS NOT NULL) s
     GROUP BY turno_id`);
  return new Map(rows.map(({ turnoId, ...senales }) => [turnoId, senales]));
}

/** Por la fecha en que se anotaron; lo anulado después también se ve. No pasan por ninguna caja. */
export async function leerRetenciones(
  tx: Transaccion,
  { inicio, fin }: Tramo,
  maximo: number,
): Promise<readonly RetencionesAnotadas[]> {
  const { rows } = await tx.execute<FilaRetencion>(sql`
    SELECT o.compania_id AS "companiaId", o.retencion, o.registrado_por AS "cuentaId", count(*)::int AS cuantas,
           coalesce(sum(o.monto) FILTER (WHERE d.id IS NULL), 0)::text AS vigente,
           coalesce(sum(o.monto) FILTER (WHERE d.id IS NOT NULL), 0)::text AS anulado
      FROM (SELECT * FROM pagos_compania WHERE ${EN_SEDE} AND retencion IS NOT NULL AND anula_id IS NULL
               AND registrado_en >= ${inicio.toISOString()}::timestamptz
               AND registrado_en < ${fin.toISOString()}::timestamptz) o
      LEFT JOIN pagos_compania d ON d.empresa_id = ${EMPRESA} AND d.anula_id = o.id
     GROUP BY o.compania_id, o.retencion, o.registrado_por
     ORDER BY sum(o.monto) DESC, o.compania_id, o.retencion, o.registrado_por LIMIT ${maximo}`);
  return rows.map(({ vigente, anulado, companiaId, retencion, cuentaId, cuantas }) => ({
    ...{ companiaId, retencion, cuentaId, cuantas },
    ...{ vigente: dinero(vigente), anulado: dinero(anulado) },
  }));
}
