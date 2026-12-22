import type { TransaccionAbierta } from '../../aplicacion/puertos/transaccion-abierta';
import type { Transaccion } from './transaccion';

/** Lo entrega la infraestructura que abrió la transacción al puerto público de otro módulo (ADR-0014). */
export const compartir = (tx: Transaccion): TransaccionAbierta =>
  tx as unknown as TransaccionAbierta;

/** Lo usa el adaptador de ese puerto. No abre, confirma ni revierte: eso es de quien la abrió. */
export const recibir = (abierta: TransaccionAbierta): Transaccion =>
  abierta as unknown as Transaccion;
