import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { exito, fallo, type Resultado } from '@/compartido/dominio/resultado';

import type { RepositorioEstadoServicio } from '../aplicacion/puertos/repositorio-estado-servicio';
import { erroresEstadoServicio, type ErrorEstadoServicio } from '../dominio/error-estado-servicio';
import type { EstadoServicio } from '../dominio/estado-servicio';
import { aEstadoServicio, esquemaRespuestaSalud } from './esquema-respuesta-salud';

export const RUTA_SALUD = '/api/v1/salud';

/** Adaptador HTTP del puerto: consulta la API y valida la respuesta con zod. */
export function crearRepositorioEstadoServicioHttp(
  cliente: ClienteHttp,
): RepositorioEstadoServicio {
  return {
    async obtener() {
      const respuesta = await cliente.obtenerJson(RUTA_SALUD);
      if (respuesta.ok) return validar(respuesta.valor);
      return traducirError(respuesta.error);
    },
  };
}

function validar(datos: unknown): Resultado<EstadoServicio, ErrorEstadoServicio> {
  const analisis = esquemaRespuestaSalud.safeParse(datos);
  return analisis.success
    ? exito(aEstadoServicio(analisis.data))
    : fallo(erroresEstadoServicio.respuestaInvalida());
}

function traducirError(error: ErrorHttp): Resultado<EstadoServicio, ErrorEstadoServicio> {
  switch (error.tipo) {
    case 'red':
      return fallo(erroresEstadoServicio.inalcanzable());
    case 'tiempo-agotado':
      return fallo(erroresEstadoServicio.tiempoAgotado());
    case 'formato':
      return fallo(erroresEstadoServicio.respuestaInvalida());
    case 'respuesta': {
      // Un backend degradado puede responder 503 con un cuerpo de salud válido.
      const analisis = esquemaRespuestaSalud.safeParse(error.cuerpo);
      return analisis.success
        ? exito(aEstadoServicio(analisis.data))
        : fallo(erroresEstadoServicio.conError(error.estado));
    }
  }
}
