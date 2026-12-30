import { sql } from 'drizzle-orm';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Cancelacion } from '../dominio/cancelacion';

/** Con el turno de reservas tomado. La base exige este orden: solo suelta noches una cancelación de esa reserva. */
export async function cancelar(
  tx: Transaccion,
  canceladas: readonly (Cancelacion & { readonly reservaId: string })[],
): Promise<void> {
  if (canceladas.length === 0) return;
  const ids = canceladas.map((c) => c.reservaId);
  await tx.execute(sql`
    INSERT INTO cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
    SELECT ${LLAVE_SEDE}, c.reserva_id, c.motivo, c.penalidad
      FROM unnest(${sql.param(ids)}::uuid[], ${sql.param(canceladas.map((c) => c.motivo))}::text[],
                  ${sql.param(canceladas.map((c) => c.penalidad.aTexto()))}::numeric[])
        AS c (reserva_id, motivo, penalidad)`);
  const { rowCount } = await tx.execute(sql`
    UPDATE estadias SET liberada_por = reserva_id
     WHERE ${EN_SEDE} AND reserva_id = ANY(${sql.param(ids)}::uuid[])`);
  if (rowCount !== ids.length) throw new Error('Una reserva cancelada no soltó sus noches');
}
