import { leerTextoVisible } from '@gesthor/dominio';

export { leerTextoVisible };

/** Largo de un nombre de persona, en caracteres, una vez colapsados los espacios (#61). */
export const LARGO_NOMBRE = { minimo: 2, maximo: 120 } as const;

const ALGUNA_LETRA = /\p{L}/u;

/** El nombre tal como se guarda (espacios colapsados), o null si no sirve como nombre de una persona. */
export function leerNombrePersona(texto: string): string | null {
  const nombre = leerTextoVisible(texto, LARGO_NOMBRE);
  return nombre !== null && ALGUNA_LETRA.test(nombre) ? nombre : null;
}
