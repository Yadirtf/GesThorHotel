import type { EstadoDeHoja, FirmaVista, PedidoDeFirma, RespuestaHoja } from '../../dominio/hoja';

/** La hoja que firma quien llega (#98). */
export interface ServicioHojas {
  readonly consultarHoja: (reservaId: string) => RespuestaHoja<EstadoDeHoja>;
  /** Repetir el mismo pedido no la guarda dos veces. */
  readonly firmarHoja: (pedido: PedidoDeFirma) => RespuestaHoja<null>;
  /** Queda registrado quién la vio. */
  readonly verFirma: (reservaId: string, llegadaId: string) => RespuestaHoja<FirmaVista>;
}
