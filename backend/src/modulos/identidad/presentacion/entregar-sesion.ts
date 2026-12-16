import type { Resultado } from '@gesthor/dominio';
import type { Response } from 'express';
import type { ErrorSesion } from '../aplicacion/errores-sesion';
import type { SesionIniciada } from '../aplicacion/iniciar-sesion';
import { borrarCookieSesion, ponerCookieSesion } from './cookie-sesion';
import { excepcionDeSesion } from './errores-sesion-http';

/** Error → excepción HTTP (con Retry-After si hay espera). Una sesión terminada también borra la cookie. */
export function exigirExito<T>(resultado: Resultado<T, ErrorSesion>, respuesta: Response): T {
  if (resultado.ok) return resultado.valor;
  if (resultado.error.codigo === 'sesion.invalida') borrarCookieSesion(respuesta);
  if (resultado.error.segundos)
    respuesta.setHeader('Retry-After', String(resultado.error.segundos));
  throw excepcionDeSesion(resultado.error);
}

/** Pone el refresh en la cookie y devuelve el token: el refresh nunca va en el cuerpo. */
export function entregarSesion(
  sesion: SesionIniciada,
  respuesta: Response,
): { tokenAcceso: string; venceEn: string } {
  ponerCookieSesion(respuesta, sesion.refresh);
  return { tokenAcceso: sesion.acceso.token, venceEn: sesion.acceso.venceEn.toISOString() };
}
