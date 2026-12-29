import { sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';

/** Cerrar toma el mismo `turnoDeFolios`: si dice que sí, sigue abierta cuando el pago se guarda. */
export async function tieneCaja(tx: Transaccion, cuentaId: string): Promise<boolean> {
  const { rowCount } = await tx.execute(sql`
    SELECT 1 FROM turnos_caja WHERE ${EN_SEDE} AND abierto_por = ${cuentaId} AND cerrado_en IS NULL`);
  return rowCount === 1;
}

const COBROS = { movimientos_folio: sql`movimientos_folio`, pagos_compania: sql`pagos_compania` };

/** Lo cobrado sin caja, antes de #97, no es de nadie; lo retenido por una empresa, tampoco. */
export async function esDeSuCaja(
  tx: Transaccion,
  cuentaId: string,
  tabla: keyof typeof COBROS,
  id: string,
): Promise<boolean> {
  const { rowCount } = await tx.execute(sql`
    SELECT 1 FROM turnos_caja WHERE ${EN_SEDE} AND abierto_por = ${cuentaId}
       AND id = (SELECT turno_id FROM ${COBROS[tabla]} WHERE ${EN_SEDE} AND id = ${id})`);
  return rowCount === 1;
}
