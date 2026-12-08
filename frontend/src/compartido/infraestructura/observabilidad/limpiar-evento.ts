import type { ErrorEvent } from '@sentry/browser';

/** Deja solo el origen y la ruta: la query y el fragmento pueden llevar datos de huéspedes o tokens. */
export function sinQuery(url: string | undefined): string | undefined {
  return url?.split(/[?#]/)[0];
}

/** Primera línea, sin correos ni números largos (documentos, teléfonos) y recortada a 200. */
export function sanearMensaje(mensaje: string): string {
  const saneado = (mensaje.split('\n')[0] ?? '')
    .replace(/[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/g, '[correo]')
    .replace(/\d[\d\s.-]{4,}\d/g, '[número]')
    .trim();
  return saneado.length > 200 ? `${saneado.slice(0, 200)}…` : saneado;
}

/**
 * Último filtro antes de enviar a Sentry: sin cabeceras, cookies, cuerpo, usuario ni migas,
 * con la URL recortada a su ruta y los mensajes de error saneados.
 */
export function limpiarEvento(evento: ErrorEvent): ErrorEvent {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- se descartan a propósito
  const { request, user, breadcrumbs, exception, message, ...resto } = evento;
  const url = sinQuery(request?.url);
  return {
    ...resto,
    ...(message === undefined ? {} : { message: sanearMensaje(message) }),
    ...(exception?.values
      ? {
          exception: {
            values: exception.values.map((valor) =>
              valor.value === undefined ? valor : { ...valor, value: sanearMensaje(valor.value) },
            ),
          },
        }
      : {}),
    ...(url === undefined ? {} : { request: { url } }),
  };
}
