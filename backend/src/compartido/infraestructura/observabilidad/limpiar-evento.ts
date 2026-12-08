import type { ErrorEvent } from '@sentry/node';
import { sanearMensaje } from '../../aplicacion/observabilidad/sanear-mensaje';
import { rutaSinQuery } from '../registro/serializadores';

/**
 * Último filtro antes de enviar a Sentry: deja solo método y ruta sin query string, sanea el
 * mensaje de cada excepción (los errores de consulta traen parámetros con datos de huéspedes)
 * y quita cabeceras, cookies, cuerpo, IP, usuario, servidor y datos de migas.
 */
export function limpiarEvento(evento: ErrorEvent): ErrorEvent {
  const { request, exception, message, ...resto } = evento;
  return {
    ...resto,
    ...(message === undefined ? {} : { message: sanearMensaje(message) }),
    ...(exception
      ? {
          exception: {
            values: exception.values?.map((valor) => ({
              ...valor,
              ...(valor.value === undefined ? {} : { value: sanearMensaje(valor.value) }),
            })),
          },
        }
      : {}),
    ...(request ? { request: { method: request.method, url: rutaSinQuery(request.url) } } : {}),
    user: undefined,
    server_name: undefined,
    breadcrumbs: evento.breadcrumbs?.map(({ category, level, timestamp, type }) => ({
      category,
      level,
      timestamp,
      type,
    })),
  };
}
