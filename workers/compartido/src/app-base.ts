import { Hono, type Env } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import { BYTES_MAXIMOS_CUERPO } from '@gesthor/firma-borde';
import { type Registro } from './registro.js';

/** Respuesta de error uniforme, igual a la de la API del núcleo: sin trazas ni detalles internos. */
export interface ErrorBorde {
  readonly estado: number;
  readonly codigo: string;
  readonly mensaje: string;
}

const errorJson = (codigo: string, mensaje: string, estado: number): ErrorBorde => ({
  estado,
  codigo,
  mensaje,
});

/**
 * App Hono con lo que todo Worker de borde necesita: id de petición, cabeceras de seguridad estrictas
 * (son APIs, no sirven HTML), límite de cuerpo y errores JSON sin filtrar detalles.
 */
export function crearAppBase<E extends Env = Env>(registro: Registro): Hono<E> {
  const app = new Hono<E>();
  app.use(requestId({ headerName: 'x-id-peticion' }));
  app.use(
    secureHeaders({
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      strictTransportSecurity: 'max-age=63072000; includeSubDomains; preload',
      crossOriginResourcePolicy: 'same-origin',
      referrerPolicy: 'no-referrer',
    }),
  );
  app.use(
    bodyLimit({
      maxSize: BYTES_MAXIMOS_CUERPO,
      onError: (c) =>
        c.json(errorJson('cuerpo-demasiado-grande', 'El cuerpo es demasiado grande.', 413), 413),
    }),
  );
  app.notFound((c) => c.json(errorJson('no-encontrado', 'Recurso no encontrado.', 404), 404));
  app.onError((error, c) => {
    registro.escribir('error', 'Error no controlado', {
      idPeticion: c.get('requestId'),
      tipo: error.name,
    });
    return c.json(errorJson('error-interno', 'Ocurrió un error inesperado.', 500), 500);
  });
  return app;
}
