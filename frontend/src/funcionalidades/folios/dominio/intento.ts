import type { ErrorAnotar, Folio, PedidoDeAnulacion } from './folio';

/** Lo último que se mandó de un consumo, de un pago, de una devolución o de una anulación. */
export interface Intento<P> {
  readonly pedido: P;
  /** null: esperando la respuesta. */
  readonly error: ErrorAnotar | null;
  /** Desde cuándo no se sabe si quedó, en milisegundos; null si la API ya lo dijo. */
  readonly dudaDesde: number | null;
  /** La API dijo que sí: lo que otra persona cambie después no lo quita. */
  readonly quedo?: boolean;
}

const esIncierto = (error: ErrorAnotar): boolean =>
  error === 'sin-conexion' || error === 'inesperado';

/** La API los da antes de mirar la cuenta: no aclaran si el intento anterior quedó. */
const SIN_MIRAR: ReadonlySet<ErrorAnotar> = new Set([
  'muy-seguido',
  'sin-permiso',
  'pide-contrasena',
]);

export const alEnviar = <P>(previo: Intento<P> | null, pedido: P): Intento<P> => ({
  pedido,
  error: null,
  dudaDesde: previo?.dudaDesde ?? null,
});

export function alFallar<P>(intento: Intento<P>, error: ErrorAnotar, ahora: number): Intento<P> {
  if (esIncierto(error)) return { ...intento, error, dudaDesde: ahora };
  if (intento.dudaDesde !== null && SIN_MIRAR.has(error)) return { ...intento, error };
  return { ...intento, error, dudaDesde: null };
}

/** Hasta volver a leer la cuenta después del fallo no se sabe si quedó. La relectura puede salir en el mismo milisegundo. */
export const enDuda = (intento: Intento<unknown> | null, leidoEn: number): boolean =>
  intento !== null && intento.dudaDesde !== null && leidoEn < intento.dudaDesde;

/** Con otro motivo lo anuló otra persona, y no este pedido. */
export const anuladoEn = (folio: Folio, { movimientoId, motivo }: PedidoDeAnulacion): boolean =>
  folio.movimientos.some(({ id, anulado }) => id === movimientoId && anulado?.motivo === motivo);

export const anotadoEn = (
  folio: Folio,
  { movimientoId }: { readonly movimientoId: string },
): boolean => folio.movimientos.some(({ id }) => id === movimientoId);
