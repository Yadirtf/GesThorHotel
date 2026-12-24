import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { ReservaPorLlegar } from '../aplicacion/puertos/cuenta-de-reserva';

/** Por la salida, que es el índice que hay: quien entra desde hoy sale después. No recorre las estadías que ya pasaron. */
export async function leerPorLlegar(
  tx: Transaccion,
  hoy: Fecha,
): Promise<readonly ReservaPorLlegar[]> {
  const { rows } = await tx.execute<ReservaPorLlegar & Record<string, unknown>>(sql`
    WITH llegan AS MATERIALIZED (
      SELECT r.empresa_id, r.sede_id, r.id, r.numero, r.grupo_id, r.compania_id, e.entrada, e.llegada_id IS NULL AS por_llegar
        FROM estadias e
        JOIN reservas r
          ON r.empresa_id = e.empresa_id AND r.sede_id = e.sede_id AND r.id = e.reserva_id
       WHERE e.empresa_id = public.app_empresa_id() AND e.sede_id = public.app_sede_id()
         AND e.salida > ${hoy} AND e.entrada >= ${hoy} AND e.liberada_por IS NULL
    ), todas AS (
      SELECT id, numero, grupo_id, compania_id, entrada, por_llegar FROM llegan
      UNION ALL
      SELECT r.id, r.numero, r.grupo_id, r.compania_id, e.entrada, false
        FROM (SELECT DISTINCT empresa_id, sede_id, grupo_id FROM llegan WHERE grupo_id IS NOT NULL) d
        JOIN reservas r
          ON r.empresa_id = d.empresa_id AND r.sede_id = d.sede_id AND r.grupo_id = d.grupo_id
        JOIN estadias e
          ON e.empresa_id = r.empresa_id AND e.sede_id = r.sede_id AND e.reserva_id = r.id
       WHERE e.liberada_por IS NULL AND e.entrada < ${hoy}
    )
    SELECT t.id AS "reservaId", t.numero, t.entrada::text, t.grupo_id AS "grupoId",
           coalesce(t.compania_id, g.compania_id) AS "companiaId", t.por_llegar AS "porLlegar"
      FROM todas t
      LEFT JOIN grupos g
        ON g.empresa_id = public.app_empresa_id() AND g.sede_id = public.app_sede_id()
       AND g.id = t.grupo_id`);
  return rows;
}
