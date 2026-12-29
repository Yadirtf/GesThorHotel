import { sql, type SQL } from 'drizzle-orm';
import { traducirChoques } from '../../../compartido/infraestructura/base-datos/choques';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { MotivoDeTraslado, Traslado, TrasladoNuevo } from '../dominio/traslado';
import { dinero } from './deuda-pg';

type Fila = Record<string, unknown> & {
  readonly id: string;
  readonly reservaId: string;
  readonly cuenta: number;
  readonly companiaId: string;
  readonly monto: string;
  readonly plazoDias: number;
  readonly registradoEn: string;
  readonly anulaId: string | null;
  readonly motivo: MotivoDeTraslado | null;
};

/** Los que pueden chocar y no se ven desde la sede. */
export const CHOQUES_TRASLADO = {
  traslados_folio_pkey: 'folio.id_en_uso',
  traslados_folio_una_anulacion: 'folio.ya_anulado',
  // Disparador de la 0056: la empresa ya pagó o retuvo, y quedaría con saldo a favor o con demasiado retenido.
  companias_saldo_a_favor: 'folio.traslado_pagado',
  companias_retencion_excesiva: 'folio.traslado_pagado',
} as const;

const COLUMNAS = sql`id, reserva_id AS "reservaId", cuenta::int, compania_id AS "companiaId", monto::text,
  plazo_dias::int AS "plazoDias", anula_id AS "anulaId", motivo,
  to_char(registrado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "registradoEn"`;

/** Los de la sede activa que cumplan `resto`, del más antiguo al más nuevo. */
export async function leerTraslados(tx: Transaccion, resto: SQL): Promise<readonly Traslado[]> {
  const { rows } = await tx.execute<Fila>(sql`
    SELECT ${COLUMNAS} FROM traslados_folio WHERE ${EN_SEDE} ${resto} ORDER BY registrado_en, id`);
  return rows.map(aTraslado);
}

export async function guardarTraslado(tx: Transaccion, t: TrasladoNuevo): Promise<Traslado> {
  const { rows } = await traducirChoques(
    tx.execute<Fila>(sql`
      INSERT INTO traslados_folio (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias,
        anula_id, motivo)
      VALUES (${LLAVE_SEDE}, ${t.id}, ${t.reservaId}, ${t.cuenta}, ${t.companiaId}, ${t.monto.aTexto()},
        ${t.plazoDias}, ${t.anulacion?.anulaId ?? null}, ${t.anulacion?.motivo ?? null})
      RETURNING ${COLUMNAS}`),
    CHOQUES_TRASLADO,
  );
  const [fila] = rows;
  if (!fila) throw new Error('El traslado no se guardó');
  return aTraslado(fila);
}

const aTraslado = ({ monto, registradoEn, anulaId, motivo, ...fila }: Fila): Traslado => ({
  ...{ id: fila.id, reservaId: fila.reservaId, cuenta: fila.cuenta, companiaId: fila.companiaId },
  ...{ plazoDias: fila.plazoDias, monto: dinero(monto), registradoEn: new Date(registradoEn) },
  anulacion: anulaId && motivo ? { anulaId, motivo } : null,
});
