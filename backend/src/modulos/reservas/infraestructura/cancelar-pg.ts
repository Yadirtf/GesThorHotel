import { sql } from 'drizzle-orm';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Cancelacion } from '../dominio/cancelacion';

/** Con el turno de reservas tomado. La base exige este orden: solo suelta noches una cancelación de esa reserva. */
export async function cancelar(
  tx: Transaccion,
  reservaId: string,
  { motivo, penalidad }: Cancelacion,
): Promise<void> {
  await tx.execute(sql`
    INSERT INTO cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
    VALUES (${LLAVE_SEDE}, ${reservaId}, ${motivo}, ${penalidad.aTexto()})`);
  const { rowCount } = await tx.execute(sql`
    UPDATE estadias SET liberada_por = reserva_id WHERE ${EN_SEDE} AND reserva_id = ${reservaId}`);
  if (rowCount !== 1) throw new Error('La reserva cancelada no soltó sus noches');
}
