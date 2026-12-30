import type { Dinero } from '@gesthor/dominio';

import type { Medio } from '@/compartido/dominio/medios-pago';
import type { Retencion } from '@/compartido/dominio/retenciones';

import type { ErrorVer, EstadoDeCuenta, LoPagado, MotivoDePago } from './estado-de-cuenta';

export interface PedidoDePago {
  /** Lo genera la app: repetirlo no lo anota dos veces. */
  readonly movimientoId: string;
  readonly companiaId: string;
  readonly monto: Dinero;
  /** Lo que debía en la sede según la pantalla: si ya no es eso, no se guarda. */
  readonly saldoVisto: Dinero;
  readonly por:
    | { readonly clase: 'pago'; readonly medio: Medio }
    | { readonly clase: 'retencion'; readonly retencion: Retencion };
}
export type Clase = PedidoDePago['por']['clase'];

export interface PedidoDeAnulacion {
  /** El pago o la retención que quedó mal: repetirlo no lo anula dos veces. */
  readonly movimientoId: string;
  readonly companiaId: string;
  readonly motivo: MotivoDePago;
}

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no guardó nada. */
export type ErrorAnotar =
  | ErrorVer
  | 'deuda-cambio'
  | 'pago-mayor'
  | 'retencion-excesiva'
  | 'caja-cerrada'
  | 'id-en-uso'
  | 'ya-anulado'
  | 'anular-propio'
  | 'empresa-archivada'
  | 'sede-inactiva'
  | 'pide-contrasena'
  | 'datos'
  | 'rechazado';

export const pagoDe = (
  { renglones }: Pick<EstadoDeCuenta, 'renglones'>,
  id: string,
): LoPagado | null =>
  renglones.find((r): r is LoPagado => r.clase !== 'cuenta' && r.id === id) ?? null;

/** El mismo id con otros datos es de un intento anterior, y no este pedido. */
export function anotadoEn(
  estado: EstadoDeCuenta,
  { movimientoId, monto, por }: PedidoDePago,
): boolean {
  const suyo = pagoDe(estado, movimientoId);
  if (!suyo?.monto.esIgualA(monto)) return false;
  return por.clase === 'pago'
    ? suyo.clase === 'pago' && suyo.medio === por.medio
    : suyo.clase === 'retencion' && suyo.retencion === por.retencion;
}
/** Con otro motivo lo anuló otra persona, y no este pedido. */
export const anuladoEn = (
  estado: EstadoDeCuenta,
  { movimientoId, motivo }: PedidoDeAnulacion,
): boolean => pagoDe(estado, movimientoId)?.deshecho?.motivo === motivo;
