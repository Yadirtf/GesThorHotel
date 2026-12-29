import type { Dinero, Resultado } from '@gesthor/dominio';

import type { ErrorVer, EstadoDeCuenta, LoQueDeben } from '../../dominio/estado-de-cuenta';
import type { ErrorAnotar, PedidoDeAnulacion, PedidoDePago } from '../../dominio/pago-de-empresa';

/** Lo que la app necesita de la API para cobrarles a las empresas. Repetir un pedido no lo anota dos veces. */
export interface ServicioPorCobrar {
  readonly empresas: () => Promise<Resultado<LoQueDeben, ErrorVer>>;
  readonly estado: (
    companiaId: string,
    cursor?: string,
  ) => Promise<Resultado<EstadoDeCuenta, ErrorVer>>;
  /** Responde lo que sigue debiendo en la sede. */
  readonly registrar: (pedido: PedidoDePago) => Promise<Resultado<Dinero, ErrorAnotar>>;
  readonly anular: (pedido: PedidoDeAnulacion) => Promise<Resultado<Dinero, ErrorAnotar>>;
}
