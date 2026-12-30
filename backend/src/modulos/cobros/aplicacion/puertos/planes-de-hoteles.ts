import type { Fecha } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';

/** El plan que un hotel pagó de último. */
export interface PlanPagado {
  readonly hotelId: string;
  readonly nombre: string;
  /** El primer día que ya no cubre. */
  readonly hasta: Fecha;
}

/** La base comprueba que la sesión sea de un operador. Un hotel sin plan no sale. */
export interface LectorPlanesDeHoteles {
  leer(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<readonly PlanPagado[] | 'sin-permiso'>;
}

export const LECTOR_PLANES_DE_HOTELES = Symbol('LectorPlanesDeHoteles');
