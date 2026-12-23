import { createHash } from 'node:crypto';
import type { PorCobrar } from '../aplicacion/puertos/pasarela';

/** Firma de integridad: quien cambie el monto, la referencia o el vencimiento no puede pagar. */
export const firmarPago = ({ referencia, total, venceEn }: PorCobrar, secreto: string): string =>
  createHash('sha256')
    .update(`${referencia}${total.centavos}${total.moneda}${venceEn.toISOString()}${secreto}`)
    .digest('hex');
