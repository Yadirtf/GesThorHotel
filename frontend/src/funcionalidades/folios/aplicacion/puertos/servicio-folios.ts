import type {
  PedidoDeAnulacion,
  PedidoDeConsumo,
  PedidoDePago,
  RespuestaAnotar,
  RespuestaVer,
} from '../../dominio/folio';

/** Lo que la app necesita de la API para la cuenta de una reserva. Repetir un pedido no lo anota dos veces. */
export interface ServicioFolios {
  readonly ver: (reservaId: string) => RespuestaVer;
  readonly cargarConsumo: (pedido: PedidoDeConsumo) => RespuestaAnotar;
  readonly registrarPago: (pedido: PedidoDePago) => RespuestaAnotar;
  readonly anular: (pedido: PedidoDeAnulacion) => RespuestaAnotar;
}
