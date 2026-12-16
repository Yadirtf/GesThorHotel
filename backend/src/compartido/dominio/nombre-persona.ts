/** Largo de un nombre de persona, en caracteres, una vez colapsados los espacios (#61). */
export const LARGO_NOMBRE = { minimo: 2, maximo: 120 } as const;

/**
 * Control, formato invisible (bidi, ancho cero), uso privado y sustitutos sueltos. PostgreSQL no guarda NUL en
 * un text (respondía 500) y los invisibles dejan nombres vacíos o volteados en listas y documentos.
 */
const INVISIBLES = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u;
const ALGUNA_LETRA = /\p{L}/u;

/**
 * Un texto que se muestra a personas (nombre, razón social, ciudad) tal como se guarda: espacios colapsados,
 * largo contado en caracteres y sin invisibles. null si no cumple.
 */
export function leerTextoVisible(
  texto: string,
  largo: { readonly minimo: number; readonly maximo: number },
): string | null {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  const caracteres = Array.from(limpio).length;
  if (caracteres < largo.minimo || caracteres > largo.maximo) return null;
  return INVISIBLES.test(limpio) ? null : limpio;
}

/** El nombre tal como se guarda (espacios colapsados), o null si no sirve como nombre de una persona. */
export function leerNombrePersona(texto: string): string | null {
  const nombre = leerTextoVisible(texto, LARGO_NOMBRE);
  return nombre !== null && ALGUNA_LETRA.test(nombre) ? nombre : null;
}
