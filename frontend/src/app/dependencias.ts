import { mapearResultado, type Resultado } from '@/compartido/dominio/resultado';
import { leerEntorno } from '@/compartido/infraestructura/configuracion/entorno';
import { crearClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ConsultarEstadoServicio } from '@/funcionalidades/estado-servicio';
import {
  crearConsultarEstadoServicio,
  crearRepositorioEstadoServicioHttp,
} from '@/funcionalidades/estado-servicio/composicion';

/** Casos de uso disponibles para la presentación. Crece con cada funcionalidad. */
export interface Dependencias {
  readonly consultarEstadoServicio: ConsultarEstadoServicio;
}

/**
 * Raíz de composición: único sitio que conoce todas las capas. Crea los
 * adaptadores de infraestructura y con ellos construye los casos de uso.
 */
export function crearDependencias(
  fuenteEntorno: Record<string, unknown>,
): Resultado<Dependencias, string> {
  return mapearResultado(leerEntorno(fuenteEntorno), (entorno) => {
    const clienteHttp = crearClienteHttp({ urlBase: entorno.urlApi });
    return {
      consultarEstadoServicio: crearConsultarEstadoServicio(
        crearRepositorioEstadoServicioHttp(clienteHttp),
      ),
    };
  });
}
