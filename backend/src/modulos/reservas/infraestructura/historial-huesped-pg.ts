import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { ReservaPasada } from '../aplicacion/puertos/reservas';
import type { Motivo } from '../dominio/cancelacion';
import { aDinero } from './leer-reservas-pg';

interface FilaPasada extends Record<string, unknown> {
  readonly reservaId: string;
  readonly sedeId: string;
  readonly numero: number;
  readonly tipoId: string;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly total: string;
  readonly motivo: Motivo | null;
  readonly penalidad: string | null;
}

/** Las que están a su nombre y donde se alojó (#98). Las sedes las pone el contexto. Primero se eligen las más recientes y solo a esas se les suman las noches. */
export async function leerDeHuesped(
  tx: Transaccion,
  huespedId: string,
  maximo: number,
): Promise<readonly ReservaPasada[]> {
  const { rows } = await tx.execute<FilaPasada>(sql`
    WITH r AS MATERIALIZED (
      SELECT v.empresa_id, v.sede_id, v.id, v.numero, v.tipo_id, e.entrada, e.salida
        FROM reservas v
        JOIN estadias e
          ON e.empresa_id = v.empresa_id AND e.sede_id = v.sede_id AND e.reserva_id = v.id
       WHERE v.empresa_id = public.app_empresa_id() AND v.sede_id = ANY (public.app_sedes())
         AND v.id = ANY (ARRAY(
           SELECT id FROM reservas
            WHERE empresa_id = public.app_empresa_id() AND huesped_id = ${huespedId}
           UNION
           SELECT l.reserva_id FROM llegadas l
             JOIN estadias a ON a.empresa_id = l.empresa_id AND a.sede_id = l.sede_id
                            AND a.reserva_id = l.reserva_id AND a.llegada_id = l.id
            WHERE l.empresa_id = public.app_empresa_id() AND l.huesped_id = ${huespedId}))
       ORDER BY e.entrada DESC, v.id DESC LIMIT ${maximo}
    )
    SELECT r.id AS "reservaId", r.sede_id AS "sedeId", r.numero, r.tipo_id AS "tipoId",
           r.entrada::text, r.salida::text, c.motivo, c.penalidad::text,
           (SELECT sum(n.precio)::text FROM noches_reserva n
             WHERE n.empresa_id = r.empresa_id AND n.sede_id = r.sede_id AND n.reserva_id = r.id) AS total
      FROM r
      LEFT JOIN cancelaciones c
        ON c.empresa_id = r.empresa_id AND c.sede_id = r.sede_id AND c.reserva_id = r.id
     ORDER BY r.entrada DESC, r.id DESC`);
  return rows.map(({ total, motivo, penalidad, ...fila }) => ({
    ...fila,
    total: aDinero(total),
    cancelacion:
      motivo === null || penalidad === null ? null : { motivo, penalidad: aDinero(penalidad) },
  }));
}
