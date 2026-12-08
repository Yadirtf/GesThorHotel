import type { ErrorEvent } from '@sentry/node';
import { rutaSinQuery } from '../registro/serializadores';

/**
 * Último filtro antes de enviar a Sentry: deja solo método y ruta sin query string.
 * Quita cabeceras, cookies, cuerpo, IP y usuario, y migas con datos (pueden traer huéspedes o tokens).
 */
export function limpiarEvento(evento: ErrorEvent): ErrorEvent {
  const { request, ...resto } = evento;
  return {
    ...resto,
    ...(request ? { request: { method: request.method, url: rutaSinQuery(request.url) } } : {}),
    user: undefined,
    breadcrumbs: evento.breadcrumbs?.map(({ category, level, timestamp, type }) => ({
      category,
      level,
      timestamp,
      type,
    })),
  };
}
