import { sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';

/** Cerrar toma el mismo `turnoDeFolios`: si dice que sí, sigue abierta cuando el pago se guarda. */
export async function tieneCaja(tx: Transaccion, cuentaId: string): Promise<boolean> {
  const { rowCount } = await tx.execute(sql`
    SELECT 1 FROM turnos_caja WHERE ${EN_SEDE} AND abierto_por = ${cuentaId} AND cerrado_en IS NULL`);
  return rowCount === 1;
}

/** Lo cobrado sin caja, antes de #97, no es de nadie. */
export async function esDeSuCaja(
  tx: Transaccion,
  cuentaId: string,
  movimientoId: string,
): Promise<boolean> {
  const { rowCount } = await tx.execute(sql`
    SELECT 1 FROM turnos_caja WHERE ${EN_SEDE} AND abierto_por = ${cuentaId}
       AND id = (SELECT turno_id FROM movimientos_folio WHERE ${EN_SEDE} AND id = ${movimientoId})`);
  return rowCount === 1;
}
