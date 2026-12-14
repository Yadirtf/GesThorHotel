import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { CONTRASENAS_COMUNES } from './contrasenas-comunes';

export type ErrorContrasena = ErrorDominio<
  'contrasena.corta' | 'contrasena.larga' | 'contrasena.comun' | 'contrasena.igual_al_correo'
>;

export const MINIMO_CONTRASENA = 10;
export const MAXIMO_CONTRASENA = 128;

/**
 * Política de ADR-0012 (OWASP ASVS): largo, no reglas de composición. Se cuenta en caracteres, no en
 * bytes, para no castigar tildes ni eñes. Nunca se recorta: los espacios cuentan.
 */
export function validarContrasena(
  contrasena: string,
  correo: string,
): Resultado<string, ErrorContrasena> {
  const largo = [...contrasena].length;
  if (largo < MINIMO_CONTRASENA) {
    return fallo(error('contrasena.corta', `Usa al menos ${MINIMO_CONTRASENA} caracteres`));
  }
  if (largo > MAXIMO_CONTRASENA) {
    return fallo(error('contrasena.larga', `Usa como máximo ${MAXIMO_CONTRASENA} caracteres`));
  }
  const normalizada = contrasena.toLowerCase();
  if (CONTRASENAS_COMUNES.has(normalizada)) {
    return fallo(error('contrasena.comun', 'Esa contraseña es muy común: elige otra'));
  }
  const usuario = correo.split('@')[0] ?? '';
  if (
    normalizada === correo ||
    (usuario.length >= MINIMO_CONTRASENA && normalizada.includes(usuario))
  ) {
    return fallo(error('contrasena.igual_al_correo', 'La contraseña no puede contener tu correo'));
  }
  return exito(contrasena);
}

const error = (codigo: ErrorContrasena['codigo'], mensaje: string): ErrorContrasena =>
  errorDominio(codigo, mensaje);
