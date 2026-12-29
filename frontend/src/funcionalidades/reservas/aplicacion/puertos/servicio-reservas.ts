import type {
  CotizacionDeCambio,
  Lugar,
  PedidoDeCambio,
  RespuestaCambio,
} from '../../dominio/cambio';
import type {
  CostoDeCancelar,
  PedidoDeCancelar,
  RespuestaCancelar,
} from '../../dominio/cancelacion';
import type {
  Cotizacion,
  Estadia,
  HistorialDeHuesped,
  PaginaReservas,
  Pedido,
  Reserva,
  Respuesta,
  RespuestaBuscar,
} from '../../dominio/reserva';
import type { ServicioApartadas } from './servicio-apartadas';
import type { ServicioCambioHabitacion } from './servicio-cambio-habitacion';
import type { ServicioGrupos } from './servicio-grupos';
import type { ServicioHojas } from './servicio-hojas';
import type { ServicioLlegadas } from './servicio-llegadas';
import type { ServicioSinReserva } from './servicio-sin-reserva';

/** Lo que la app necesita de la API para reservar. La sede la pone el cliente en cada petición. */
export interface ServicioReservas
  extends
    ServicioGrupos,
    ServicioApartadas,
    ServicioLlegadas,
    ServicioSinReserva,
    ServicioCambioHabitacion,
    ServicioHojas {
  /** Con la empresa por la que viene, trae también su tarifa de convenio. */
  readonly cotizar: (
    estadia: Estadia,
    personas: number,
    companiaId: string | null,
  ) => Respuesta<Cotizacion>;
  /** Repetir el mismo pedido devuelve la misma reserva. */
  readonly crear: (pedido: Pedido) => Respuesta<Reserva>;
  /** Las últimas creadas, por páginas. */
  readonly ultimas: (cursor?: string) => Respuesta<PaginaReservas>;
  readonly porNumero: (numero: number) => RespuestaBuscar;
  readonly porId: (reservaId: string) => RespuestaBuscar;
  /** De la más reciente a la más antigua. */
  readonly deHuesped: (huespedId: string) => Respuesta<HistorialDeHuesped>;
  readonly costoDeCancelar: (reservaId: string) => RespuestaCancelar<CostoDeCancelar>;
  /** Repetir el mismo pedido devuelve lo que quedó. No se deshace. */
  readonly cancelar: (pedido: PedidoDeCancelar) => RespuestaCancelar<Reserva>;
  /** Cómo quedaría en otra habitación u otras fechas. No guarda nada. */
  readonly cotizarCambio: (reservaId: string, lugar: Lugar) => RespuestaCambio<CotizacionDeCambio>;
  /** Repetir el mismo pedido devuelve lo que quedó. */
  readonly cambiar: (pedido: PedidoDeCambio) => RespuestaCambio<Reserva>;
}
