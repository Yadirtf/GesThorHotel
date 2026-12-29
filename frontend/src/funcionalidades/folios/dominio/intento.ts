import type {
  Folio,
  PedidoDeAnulacion,
  PedidoDeConsumo,
  PedidoDeDevolucion,
  PedidoDePago,
} from './folio';

/** Con otro motivo lo anuló otra persona, y no este pedido. */
export const anuladoEn = (folio: Folio, { movimientoId, motivo }: PedidoDeAnulacion): boolean =>
  folio.movimientos.some(({ id, anulado }) => id === movimientoId && anulado?.motivo === motivo);

/** El mismo id con otros datos es de un intento anterior, y no este pedido. */
export const anotadoEn = (
  folio: Folio,
  pedido: PedidoDeConsumo | PedidoDePago | PedidoDeDevolucion,
): boolean =>
  folio.movimientos.some(
    ({ id, monto, medio, concepto }) =>
      id === pedido.movimientoId &&
      monto.esIgualA(pedido.monto) &&
      ('medio' in pedido ? medio === pedido.medio : concepto === pedido.concepto),
  );
