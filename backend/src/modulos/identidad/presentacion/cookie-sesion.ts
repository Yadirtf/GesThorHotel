import type { CookieOptions, Request, Response } from 'express';

/**
 * Cookie del refresh (ADR-0012): `__Host-` obliga a Secure, Path=/ y sin Domain, así solo vuelve a este mismo
 * host. SameSite=Strict: solo viaja si la app comparte sitio con la API (dominio propio).
 */
export const COOKIE_SESION = '__Host-gesthor_sesion';
const VIDA_MAXIMA_MS = 30 * 24 * 60 * 60 * 1000;
const REFRESH = /^[A-Za-z0-9_-]{43}$/;

const opciones: CookieOptions = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' };

export function ponerCookieSesion(respuesta: Response, refresh: string): void {
  respuesta.cookie(COOKIE_SESION, refresh, { ...opciones, maxAge: VIDA_MAXIMA_MS });
}

export function borrarCookieSesion(respuesta: Response): void {
  respuesta.clearCookie(COOKIE_SESION, opciones);
}

/** El refresh de la cookie, o null si no viene o no tiene la forma de uno emitido por la API. */
export function leerCookieSesion(peticion: Request): string | null {
  for (const parte of (peticion.headers.cookie ?? '').split(';')) {
    const [nombre, ...valor] = parte.trim().split('=');
    if (nombre === COOKIE_SESION) {
      const refresh = valor.join('=');
      return REFRESH.test(refresh) ? refresh : null;
    }
  }
  return null;
}
