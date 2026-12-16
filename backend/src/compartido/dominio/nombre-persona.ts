/** Largo de un nombre de persona, en caracteres, una vez colapsados los espacios (#61). */
export const LARGO_NOMBRE = { minimo: 2, maximo: 120 } as const;

/**
 * Control, formato invisible (bidi, ancho cero), uso privado y sustitutos sueltos. PostgreSQL no guarda NUL en
 * un text (respondía 500) y los invisibles dejan nombres vacíos o volteados en la lista del equipo.
 */
const INVISIBLES = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u;
const ALGUNA_LETRA = /\p{L}/u;

/** El nombre tal como se guarda (espacios colapsados), o null si no sirve como nombre de una persona. */
export function leerNombrePersona(texto: string): string | null {
  const nombre = texto.trim().replace(/\s+/g, ' ');
  const largo = [...nombre].length;
  if (largo < LARGO_NOMBRE.minimo || largo > LARGO_NOMBRE.maximo) return null;
  if (INVISIBLES.test(nombre) || !ALGUNA_LETRA.test(nombre)) return null;
  return nombre;
}
