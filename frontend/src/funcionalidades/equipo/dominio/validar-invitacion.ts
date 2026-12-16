import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { NuevaInvitacion } from './equipo';

export type CampoInvitacion = 'nombre' | 'roles';
export type ErroresInvitacion = Partial<Record<CampoInvitacion, string>>;

const LARGO = { minimo: 2, maximo: 120 } as const;
/** Letras de cualquier idioma: un nombre sin ninguna no es un nombre. */
const TIENE_LETRA = /\p{L}/u;
/** Controles e invisibles (el mismo criterio que la API): un nombre así engaña en la lista del equipo. */
const INVISIBLES = /[\p{Cc}\p{Cf}\u2028\u2029]/u;

/** Lo mínimo antes de llamar a la API; ella vuelve a validar todo. */
export function validarInvitacion(
  entrada: NuevaInvitacion,
): Resultado<NuevaInvitacion, ErroresInvitacion> {
  const errores: ErroresInvitacion = {};
  const nombre = entrada.nombre.trim().replace(/\s+/g, ' ');
  if (nombre === '') errores.nombre = 'Escribe el nombre y apellido de la persona';
  else if (
    nombre.length < LARGO.minimo ||
    nombre.length > LARGO.maximo ||
    !TIENE_LETRA.test(nombre) ||
    INVISIBLES.test(nombre)
  ) {
    errores.nombre = 'Revisa el nombre: de 2 a 120 letras, sin símbolos raros';
  }
  if (entrada.roles.length === 0) errores.roles = 'Elige el rol que tendrá en al menos una sede';
  return Object.keys(errores).length > 0 ? fallo(errores) : exito({ ...entrada, nombre });
}
