import { sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { ReservaQueLlega } from '../aplicacion/puertos/llegadas';
import { leerReserva } from './leer-reservas-pg';

/** Una reserva con su habitación, para el check-in y su firma (#98). */
export async function leerQueLlega(
  tx: Transaccion,
  reservaId: string,
): Promise<ReservaQueLlega | null> {
  const reserva = await leerReserva(tx, reservaId);
  if (!reserva) return null;
  const { rows } = await tx.execute<{ habitacionId: string; version: number }>(sql`
    SELECT habitacion_id AS "habitacionId", version FROM estadias
     WHERE ${EN_SEDE} AND reserva_id = ${reservaId}`);
  const [estadia] = rows;
  if (!estadia) throw new Error('La reserva no tiene su estadía');
  return { reserva, ...estadia };
}
