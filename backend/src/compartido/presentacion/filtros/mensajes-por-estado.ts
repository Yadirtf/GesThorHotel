/** Mensajes genéricos por estado HTTP: nunca reflejan rutas, cuerpos ni detalles internos. */
const MENSAJES: Readonly<Record<number, string>> = {
  400: 'La petición no es válida.',
  401: 'Necesitas iniciar sesión.',
  403: 'No tienes permiso para esta acción.',
  404: 'No encontramos lo que buscas.',
  405: 'Método no permitido.',
  409: 'La acción choca con el estado actual.',
  413: 'La petición es demasiado grande.',
  415: 'Tipo de contenido no soportado.',
  422: 'Los datos no son válidos.',
  429: 'Demasiadas peticiones. Intenta de nuevo en un momento.',
};

export const MENSAJE_ERROR_INTERNO = 'Ocurrió un error inesperado. Ya quedó registrado.';

export function mensajePorEstado(estado: number): string {
  return MENSAJES[estado] ?? (estado >= 500 ? MENSAJE_ERROR_INTERNO : 'La petición no es válida.');
}
