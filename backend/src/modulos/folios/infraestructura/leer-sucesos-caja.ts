import { type SQL, sql } from 'drizzle-orm';
import type { Tramo } from '../../../compartido/dominio/periodo-de-informe';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Anulacion, Devolucion, ResumenDeCajas } from '../aplicacion/puertos/informe-caja';
import type { Medio, MotivoAnulacion } from '../dominio/movimiento';
import type { MotivoPagoCompania } from '../dominio/pago-compania';
import { dinero } from './deuda-pg';
import { DE_QUIEN_COBRO, ES_DEVOLUCION, YA_ANULADA } from './leer-recaudos';
import { enTurnos } from './leer-turnos-caja';

interface Fila extends Record<string, unknown> {
  readonly id: string;
  readonly medio: Medio;
  readonly monto: string;
  readonly registradoEn: string;
}
const cuando = (columna: SQL): SQL =>
  sql`to_char(${columna} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "registradoEn"`;
const comun = ({ id, medio, monto, registradoEn }: Fila) => ({
  ...{ id, medio, monto: dinero(monto), registradoEn: new Date(registradoEn) },
});

export async function leerDevoluciones(
  tx: Transaccion,
  turnoId: string,
  maximo: number,
): Promise<readonly Devolucion[]> {
  const { rows } = await tx.execute<
    Fila & Pick<Devolucion, 'reservaId' | 'deQuienCobro' | 'anulada'>
  >(sql`
    SELECT m.id, m.reserva_id AS "reservaId", m.medio, (-m.monto)::text AS monto, ${cuando(sql`m.registrado_en`)},
           ${DE_QUIEN_COBRO} AS "deQuienCobro", ${YA_ANULADA} AS anulada
      FROM (SELECT * FROM movimientos_folio WHERE ${enTurnos([turnoId])}) m
      JOIN turnos_caja t ON t.empresa_id = public.app_empresa_id() AND t.id = m.turno_id
     WHERE ${ES_DEVOLUCION}
     ORDER BY m.registrado_en DESC, m.id DESC LIMIT ${maximo}`);
  return rows.map((f) => ({
    ...comun(f),
    ...{ reservaId: f.reservaId, deQuienCobro: f.deQuienCobro, anulada: f.anulada },
  }));
}

/** De huéspedes y de empresas. El monto es el de lo anulado, en positivo. */
export async function leerAnulaciones(
  tx: Transaccion,
  turnoId: string,
  maximo: number,
): Promise<readonly Anulacion[]> {
  const { rows } = await tx.execute<
    Fila & {
      readonly reservaId: string | null;
      readonly companiaId: string | null;
      readonly eraDevolucion: boolean;
      readonly motivo: string;
      readonly cuentaId: string | null;
    }
  >(sql`
    SELECT a.id, a.reserva_id AS "reservaId", a.compania_id AS "companiaId", a.medio, abs(a.monto)::text AS monto,
           a.monto > 0 AS "eraDevolucion", a.motivo, a.registrado_por AS "cuentaId", ${cuando(sql`a.registrado_en`)}
      FROM (SELECT id, reserva_id, NULL::uuid AS compania_id, medio, monto, motivo, registrado_por, registrado_en
              FROM movimientos_folio WHERE ${enTurnos([turnoId])} AND anula_id IS NOT NULL
             UNION ALL
            SELECT id, NULL, compania_id, medio, monto, motivo, registrado_por, registrado_en
              FROM pagos_compania WHERE ${enTurnos([turnoId])} AND anula_id IS NOT NULL) a
     ORDER BY a.registrado_en DESC, a.id DESC LIMIT ${maximo}`);
  return rows.map((f): Anulacion => {
    const suceso = { ...comun(f), cuentaId: f.cuentaId };
    if (f.companiaId) {
      const motivo = f.motivo as MotivoPagoCompania;
      return { ...suceso, clase: 'pago-empresa', companiaId: f.companiaId, motivo };
    }
    if (!f.reservaId) throw new Error('Una anulación sin reserva ni empresa');
    const clase = f.eraDevolucion ? 'devolucion' : 'pago';
    return { ...suceso, clase, reservaId: f.reservaId, motivo: f.motivo as MotivoAnulacion };
  });
}

/** Las hechas en el tramo sobre un pago de una caja abierta antes, o sobre una retención anotada antes. */
export async function leerAnuladoDeAntes(
  tx: Transaccion,
  { inicio, fin }: Tramo,
): Promise<ResumenDeCajas['anuladoDeAntes']> {
  const enEl = sql`${EN_SEDE} AND anula_id IS NOT NULL AND registrado_en >= ${inicio.toISOString()}::timestamptz
                   AND registrado_en < ${fin.toISOString()}::timestamptz`;
  const { rows } = await tx.execute<{ cuentaId: string | null; cuantas: number }>(sql`
    SELECT a.registrado_por AS "cuentaId", count(*)::int AS cuantas
      FROM (SELECT turno_id, NULL::uuid AS retencion_id, registrado_por FROM movimientos_folio
             WHERE ${enEl} AND turno_id IS NOT NULL
             UNION ALL
            SELECT turno_id, CASE WHEN turno_id IS NULL THEN anula_id END, registrado_por
              FROM pagos_compania WHERE ${enEl}) a
      LEFT JOIN turnos_caja t ON t.empresa_id = public.app_empresa_id() AND t.id = a.turno_id
      LEFT JOIN pagos_compania o ON o.empresa_id = public.app_empresa_id() AND o.id = a.retencion_id
     WHERE coalesce(t.abierto_en, o.registrado_en) < ${inicio.toISOString()}::timestamptz
     GROUP BY a.registrado_por ORDER BY count(*) DESC, a.registrado_por`);
  return rows;
}
