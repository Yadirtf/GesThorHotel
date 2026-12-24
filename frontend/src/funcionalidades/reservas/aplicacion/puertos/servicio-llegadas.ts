import type {
  PedidoDeDeshacer,
  PedidoDeLlegada,
  Preparacion,
  RespuestaLlegada,
} from '../../dominio/llegada';
import type { Reserva } from '../../dominio/reserva';

/** El check-in de una reserva (#98). */
export interface ServicioLlegadas {
  readonly prepararLlegada: (reservaId: string) => RespuestaLlegada<Preparacion>;
  /** Repetir el mismo pedido devuelve lo que quedó; con el huésped que faltaba, lo agrega. */
  readonly registrarLlegada: (pedido: PedidoDeLlegada) => RespuestaLlegada<Reserva>;
  readonly deshacerLlegada: (pedido: PedidoDeDeshacer) => RespuestaLlegada<Reserva>;
}
