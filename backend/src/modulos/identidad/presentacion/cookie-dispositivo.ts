import type { Request, Response } from 'express';
import { leerCookieSecreta } from './leer-cookie';

/**
 * Cookie que reconoce un dispositivo compartido de la sede (#203, ADR-0012). No abre nada por sí sola: solo ata las
 * sesiones que se abran ahí para cerrarlas por falta de uso. Sobrevive a cerrar la sesión.
 */
const COOKIE_DISPOSITIVO = '__Host-gesthor_dispositivo';

export function ponerCookieDispositivo(respuesta: Response, token: string, venceEn: Date): void {
  respuesta.cookie(COOKIE_DISPOSITIVO, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    expires: venceEn,
  });
}

export const leerCookieDispositivo = (peticion: Request): string | null =>
  leerCookieSecreta(peticion, COOKIE_DISPOSITIVO);
