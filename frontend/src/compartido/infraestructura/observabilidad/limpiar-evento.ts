import type { ErrorEvent } from '@sentry/browser';

/** Deja solo el origen y la ruta: la query y el fragmento pueden llevar datos de huéspedes o tokens. */
export function sinQuery(url: string | undefined): string | undefined {
  return url?.split(/[?#]/)[0];
}

/**
 * Último filtro antes de enviar a Sentry: sin cabeceras, cookies, cuerpo, usuario ni migas,
 * y con la URL recortada a su ruta.
 */
export function limpiarEvento(evento: ErrorEvent): ErrorEvent {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- se descartan a propósito
  const { request, user, breadcrumbs, ...resto } = evento;
  const url = sinQuery(request?.url);
  return { ...resto, ...(url === undefined ? {} : { request: { url } }) };
}
