import type { Resultado } from '@/compartido/dominio/resultado';

import type { ErrorEstadoServicio } from '../../dominio/error-estado-servicio';
import type { EstadoServicio } from '../../dominio/estado-servicio';

/** Puerto: de dónde se obtiene el estado del servicio. La infraestructura lo implementa. */
export interface RepositorioEstadoServicio {
  obtener(): Promise<Resultado<EstadoServicio, ErrorEstadoServicio>>;
}
