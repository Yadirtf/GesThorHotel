import type { Resultado } from '@gesthor/dominio';

import type { PedidoDeReparto } from '../../dominio/cuentas';
import type {
  ErrorVer,
  PedidoDeAnulacion,
  PedidoDeConsumo,
  PedidoDeDevolucion,
  PedidoDePago,
  RespuestaAnotar,
  RespuestaVer,
} from '../../dominio/folio';
import type { RespuestaSinAnticipo } from '../../dominio/garantia';
import type { PedidoDeReabrir, PedidoDeSalida } from '../../dominio/salida';
import type { PedidoDeSalirAntes } from '../../dominio/salir-antes';
import type { PedidoDeDeshacer, PedidoDeTraslado, Traslados } from '../../dominio/traslado';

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
  /** Qué empresa la paga y lo que ya se le pasó (#101). */
  readonly verTraslados: (reservaId: string) => Promise<Resultado<Traslados, ErrorVer>>;
  readonly pasarAEmpresa: (pedido: PedidoDeTraslado) => RespuestaAnotar;
  readonly deshacerTraslado: (pedido: PedidoDeDeshacer) => RespuestaAnotar;
  readonly anular: (pedido: PedidoDeAnulacion) => RespuestaAnotar;
  /** El check-out (#102). */
  readonly salir: (pedido: PedidoDeSalida) => RespuestaAnotar;
  /** Quita las noches que no va a dormir. */
  readonly salirAntes: (pedido: PedidoDeSalirAntes) => RespuestaAnotar;
  readonly reabrir: (pedido: PedidoDeReabrir) => RespuestaAnotar;
}
