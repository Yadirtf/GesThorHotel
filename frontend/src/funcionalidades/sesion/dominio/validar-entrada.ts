import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { CredencialesEntrada } from './sesion';

export type CampoEntrada = keyof CredencialesEntrada;
export type ErroresEntrada = Partial<Record<CampoEntrada, string>>;
export const CAMPOS_ENTRADA: readonly CampoEntrada[] = ['correo', 'contrasena'];

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Revisión mínima antes de llamar a la API: que haya correo con forma de correo y contraseña. La política
 * de contraseñas no se revisa aquí: quien entra usa la que ya tiene.
 */
export function validarCampoEntrada(
  campo: CampoEntrada,
  valores: CredencialesEntrada,
): string | undefined {
  if (campo === 'correo') {
    const correo = valores.correo.trim();
    if (correo === '') return 'Escribe tu correo';
    return CORREO.test(correo) ? undefined : 'Revisa el correo: debe verse como nombre@hotel.co';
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
    : exito({ correo: valores.correo.trim(), contrasena: valores.contrasena });
}
