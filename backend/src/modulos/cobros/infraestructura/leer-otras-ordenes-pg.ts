import { fechaEn } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { OtrasOrdenes } from '../aplicacion/puertos/ordenes';
import type { ModoPago } from '../dominio/pago';

/** Las órdenes de la empresa que se están pagando: con un pago en proceso o un enlace que todavía sirve. */
export const conPagoVivo = (modo: ModoPago, ahora: Date) => sql`
  o.empresa_id = public.app_empresa_id() AND o.estado = 'pendiente' AND EXISTS (
    SELECT 1 FROM pagos_plan p
     WHERE p.empresa_id = o.empresa_id AND p.orden_id = o.id AND p.modo = ${modo}
       AND (p.estado = 'pendiente' OR (p.estado = 'creado' AND p.vence_en > ${ahora.toISOString()}::timestamptz)))`;

/** Solo un pago real da vigencia, así que un plan activo no estorba a las pruebas. */
export async function leerOtras(
  tx: Transaccion,
  ordenId: string,
  modo: ModoPago,
  ahora: Date,
): Promise<OtrasOrdenes> {
  const hoy = fechaEn(ahora, 'America/Bogota');
  const { rows } = await tx.execute<{ conPlan: boolean; conPagoVivo: boolean }>(sql`
    SELECT ${modo} = 'real' AND EXISTS (
             SELECT 1 FROM ordenes_plan o
              WHERE o.empresa_id = public.app_empresa_id() AND o.id <> ${ordenId}
                AND o.estado = 'pagada' AND o.vigente_hasta > ${hoy}::date) AS "conPlan",
           EXISTS (SELECT 1 FROM ordenes_plan o
                    WHERE o.id <> ${ordenId} AND ${conPagoVivo(modo, ahora)}) AS "conPagoVivo"`);
  if (!rows[0]) throw new Error('La base no respondió por las demás órdenes');
  return rows[0];
}
