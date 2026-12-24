import type { Fecha, Resultado } from '@gesthor/dominio';

import type { ErrorApartar, PedidoApartar } from '../../dominio/apartadas';
import type { GrupoCompleto } from '../../dominio/grupo';

type Respuesta = Promise<Resultado<GrupoCompleto, ErrorApartar>>;

/** Guardar habitaciones para un grupo sin venderlas (#93). Todo devuelve cómo quedó el grupo. */
export interface ServicioApartadas {
  /** Repetir el mismo pedido no aparta dos veces. */
  readonly apartar: (pedido: PedidoApartar) => Respuesta;
  /** `hastaVista`: la que tenía en pantalla, para no pisar el cambio de otra persona. */
  readonly cambiarPlazo: (
    bloqueoId: string,
    plazo: { readonly hasta: Fecha; readonly hastaVista: Fecha },
  ) => Respuesta;
  /** Vuelven a la venta. Repetirlo no cambia nada. */
  readonly liberar: (bloqueoId: string) => Respuesta;
}
