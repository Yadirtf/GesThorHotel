import type { Dinero } from '@gesthor/dominio';

import type { CostoDeCancelar, Motivo, RespuestaCancelar } from '../../dominio/cancelacion';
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
  readonly porNumero: (numero: number) => RespuestaCancelar<Reserva>;
  readonly costoDeCancelar: (reservaId: string) => RespuestaCancelar<CostoDeCancelar>;
  /** Repetir el mismo pedido devuelve lo que quedó. No se deshace. */
  readonly cancelar: (pedido: PedidoDeCancelar) => RespuestaCancelar<Reserva>;
}

export interface PedidoDeCancelar {
  readonly reservaId: string;
  readonly motivo: Motivo;
  /** Lo que se le dijo al huésped: si ya no es eso, no se cancela. */
  readonly penalidadVista: Dinero;
}
