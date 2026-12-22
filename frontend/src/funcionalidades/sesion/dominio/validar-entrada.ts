import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { CredencialesEntrada } from './sesion';

export type CampoEntrada = 'identificador' | 'contrasena';
export type ErroresEntrada = Partial<Record<CampoEntrada, string>>;
export const CAMPOS_ENTRADA: readonly CampoEntrada[] = ['identificador', 'contrasena'];

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Revisión mínima antes de llamar a la API: que haya correo o usuario y contraseña. Con «@» es un correo y
 * debe verse como uno; sin «@» es un usuario y lo juzga la API, que responde igual si no existe. La política
 * de contraseñas no se revisa aquí: quien entra usa la que ya tiene.
 */
export function validarCampoEntrada(
  campo: CampoEntrada,
  valores: CredencialesEntrada,
): string | undefined {
  if (campo === 'identificador') {
    const identificador = valores.identificador.trim();
    if (identificador === '') return 'Escribe tu correo o tu usuario';
    if (!identificador.includes('@') || CORREO.test(identificador)) return undefined;
    return 'Revisa el correo: debe verse como nombre@hotel.co';
  }
  return valores.contrasena === '' ? 'Escribe tu contraseña' : undefined;
}

export function validarEntrada(
  valores: CredencialesEntrada,
): Resultado<CredencialesEntrada, ErroresEntrada> {
  const errores: ErroresEntrada = {};
  for (const campo of CAMPOS_ENTRADA) {
    const mensaje = validarCampoEntrada(campo, valores);
    if (mensaje) errores[campo] = mensaje;
  }
  return Object.keys(errores).length > 0
    ? fallo(errores)
    : exito({ identificador: valores.identificador.trim(), contrasena: valores.contrasena });
}
