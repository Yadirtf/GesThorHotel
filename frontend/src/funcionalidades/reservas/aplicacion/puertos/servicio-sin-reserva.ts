import type { Estadia, Reserva } from '../../dominio/reserva';
import type {
  HabitacionParaHoy,
  PedidoSinReserva,
  RespuestaSinReserva,
} from '../../dominio/sin-reserva';

/** Recibir a quien llega sin reserva (#103). */
export interface ServicioSinReserva {
  /** Las libres todas esas noches donde caben, también las que faltan por limpiar. */
  readonly habitacionesParaHoy: (
    estadia: Estadia,
    personas: number,
  ) => RespuestaSinReserva<readonly HabitacionParaHoy[]>;
  /** Repetir el mismo pedido devuelve lo que quedó. */
  readonly recibirSinReserva: (pedido: PedidoSinReserva) => RespuestaSinReserva<Reserva>;
}
