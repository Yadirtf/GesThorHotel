import type {
  PedidoDeHabitacion,
  PreparacionDeCambio,
  RespuestaDeHabitacion,
} from '../../dominio/cambio-habitacion';
import type { Reserva } from '../../dominio/reserva';

/** Cambiar de habitación con el huésped adentro (#103). */
export interface ServicioCambioHabitacion {
  readonly prepararCambioDeHabitacion: (
    reservaId: string,
  ) => RespuestaDeHabitacion<PreparacionDeCambio>;
  /** Repetir el mismo pedido devuelve lo que quedó. */
  readonly cambiarDeHabitacion: (pedido: PedidoDeHabitacion) => RespuestaDeHabitacion<Reserva>;
}
