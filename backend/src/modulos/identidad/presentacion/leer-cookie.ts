import type { Request } from 'express';

/** Los 256 bits que emite GeneradorSecretos, en base64url. */
const SECRETO = /^[A-Za-z0-9_-]{43}$/;

/** El secreto de esa cookie, o null si no viene o no tiene la forma de uno emitido por la API. */
export function leerCookieSecreta(peticion: Request, cookie: string): string | null {
  for (const parte of (peticion.headers.cookie ?? '').split(';')) {
    const [nombre, ...valor] = parte.trim().split('=');
    if (nombre === cookie) {
      const secreto = valor.join('=');
      return SECRETO.test(secreto) ? secreto : null;
    }
  }
  return null;
}
