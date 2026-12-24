import type { PedidoDeReparto } from '../../dominio/cuentas';
import type {
  PedidoDeAnulacion,
  PedidoDeConsumo,
  PedidoDeDevolucion,
  PedidoDePago,
  RespuestaAnotar,
  RespuestaVer,
} from '../../dominio/folio';
import type { RespuestaSinAnticipo } from '../../dominio/garantia';

/** Lo que la app necesita de la API para la cuenta de una reserva. Repetir un pedido no lo anota dos veces. */
export interface ServicioFolios {
  readonly ver: (reservaId: string) => RespuestaVer;
  /** Las que vienen y no han dejado un pago. */
  readonly sinAnticipo: () => RespuestaSinAnticipo;
  readonly cargarConsumo: (pedido: PedidoDeConsumo) => RespuestaAnotar;
  readonly registrarPago: (pedido: PedidoDePago) => RespuestaAnotar;
  /** Dinero que ya se le entregó al huésped. */
  readonly registrarDevolucion: (pedido: PedidoDeDevolucion) => RespuestaAnotar;
  /** Quién paga cada cargo. */
  readonly repartir: (pedido: PedidoDeReparto) => RespuestaAnotar;
  readonly anular: (pedido: PedidoDeAnulacion) => RespuestaAnotar;
}
