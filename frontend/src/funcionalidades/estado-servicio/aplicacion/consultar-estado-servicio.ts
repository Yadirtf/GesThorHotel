import { mapearResultado, type Resultado } from '@/compartido/dominio/resultado';

import type { ErrorEstadoServicio } from '../dominio/error-estado-servicio';
import {
  resumirEstadoServicio,
  type EstadoServicio,
  type ResumenEstadoServicio,
} from '../dominio/estado-servicio';
import type { RepositorioEstadoServicio } from './puertos/repositorio-estado-servicio';

export interface EstadoServicioConsultado {
  readonly estado: EstadoServicio;
  readonly resumen: ResumenEstadoServicio;
}

export type ConsultarEstadoServicio = () => Promise<
  Resultado<EstadoServicioConsultado, ErrorEstadoServicio>
>;

/** Caso de uso: obtiene el estado del servicio y lo acompaña de su resumen de negocio. */
export function crearConsultarEstadoServicio(
  repositorio: RepositorioEstadoServicio,
): ConsultarEstadoServicio {
  return async () =>
    mapearResultado(await repositorio.obtener(), (estado) => ({
      estado,
      resumen: resumirEstadoServicio(estado),
    }));
}
