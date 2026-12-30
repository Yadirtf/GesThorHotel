import type { Respuesta } from '../../dominio/cierre';
import type { PedidoDeCierre } from '../../dominio/marcas';

/** Puerto del cierre del día: lo implementa infraestructura/. */
export interface ServicioCierre {
  readonly ver: () => Respuesta;
  /** Repetir el mismo pedido no lo hace dos veces. */
  readonly cerrar: (pedido: PedidoDeCierre) => Respuesta;
}
