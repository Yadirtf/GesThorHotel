import type { Resultado } from '@gesthor/dominio';

import type { MiPlan } from '../../dominio/mi-plan';
import type { ErrorPago, Orden, SedeContratada } from '../../dominio/orden';

export interface PedidoOrden {
  /** Lo crea la pantalla: reintentar no crea otra orden. */
  readonly ordenId: string;
  /** El número de la oferta que se vio. */
  readonly oferta: number;
  readonly planId: string;
  readonly sedes: readonly (SedeContratada & { readonly sedeId: string })[];
}
type Respuesta<T> = Promise<Resultado<T, ErrorPago>>;

export interface ServicioPago {
  readonly crear: (pedido: PedidoOrden) => Respuesta<Orden>;
  readonly ver: (ordenId: string) => Respuesta<Orden>;
  /** El servidor le pregunta a la pasarela por esa transacción o, sin ella, por la del último pago. */
  readonly confirmar: (ordenId: string, transaccion: string | undefined) => Respuesta<Orden>;
  /** Lleva a la página de la pasarela, que al terminar vuelve a la orden. */
  readonly irAPagar: (ordenId: string) => Respuesta<undefined>;
  /** Qué tiene contratado el hotel y qué pago dejó a medias (#82). */
  readonly miPlan: () => Respuesta<MiPlan>;
}
