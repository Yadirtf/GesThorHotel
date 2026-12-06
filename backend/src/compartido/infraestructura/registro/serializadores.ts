import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Lista blanca de lo que se registra de cada petición y respuesta.
 * Nunca cabeceras, cookies, cuerpos ni query string (pueden llevar tokens o datos de huéspedes).
 */
export const serializarPeticion = (peticion: IncomingMessage & { id?: unknown }) => ({
  id: peticion.id,
  metodo: peticion.method,
  ruta: rutaSinQuery(peticion.url),
});

export const serializarRespuesta = (respuesta: ServerResponse) => ({
  estado: respuesta.statusCode,
});

export const rutaSinQuery = (url: string | undefined): string => (url ?? '').split('?')[0] ?? '';

const RUTAS_SIN_REGISTRO = new Set(['/api/v1/salud', '/api/v1/salud/vivo']);

/** Los health checks de Render no se registran; la comparación es exacta para no esconder otras rutas. */
export const ignorarEnRegistro = (peticion: IncomingMessage): boolean =>
  RUTAS_SIN_REGISTRO.has(rutaSinQuery(peticion.url));
