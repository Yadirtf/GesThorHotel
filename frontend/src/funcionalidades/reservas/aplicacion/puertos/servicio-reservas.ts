import type {
  Cotizacion,
  Estadia,
  PaginaReservas,
  Pedido,
  Reserva,
  Respuesta,
} from '../../dominio/reserva';

/** Lo que la app necesita de la API para reservar. La sede la pone el cliente en cada petición. */
export interface ServicioReservas {
  readonly cotizar: (estadia: Estadia, personas: number) => Respuesta<Cotizacion>;
  /** Repetir el mismo pedido devuelve la misma reserva. */
  readonly crear: (pedido: Pedido) => Respuesta<Reserva>;
  /** Las últimas creadas, por páginas. */
  readonly ultimas: (cursor?: string) => Respuesta<PaginaReservas>;
}
