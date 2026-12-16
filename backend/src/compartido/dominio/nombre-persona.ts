/** Largo de un nombre de persona, en caracteres, una vez colapsados los espacios (#61). */
export const LARGO_NOMBRE = { minimo: 2, maximo: 120 } as const;

/**
 * Control, formato invisible (bidi, ancho cero), uso privado, sustitutos sueltos, separadores de línea y los
 * rellenos que se ven en blanco aunque cuenten como letra (Hangul, Braille vacío). PostgreSQL no guarda NUL en
 * un text (respondía 500) y los invisibles dejan nombres vacíos o volteados en listas y documentos.
 */
const INVISIBLES = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\u115F\u1160\u3164\uFFA0\u2800]/u;
/** Más de tres marcas combinantes seguidas (texto «zalgo») desbordan la fila hacia arriba y abajo. */
const MARCAS_APILADAS = /\p{M}{4,}/u;
const ALGUNA_LETRA = /\p{L}/u;
const LETRA_O_NUMERO = /[\p{L}\p{N}]/u;

/**
 * Un texto que se muestra a personas (nombre, razón social, ciudad) tal como se guarda: espacios colapsados,
 * largo contado en caracteres, sin invisibles y con al menos una letra o un número. null si no cumple.
 */
export function leerTextoVisible(
  texto: string,
  largo: { readonly minimo: number; readonly maximo: number },
): string | null {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  const caracteres = Array.from(limpio).length;
  if (caracteres < largo.minimo || caracteres > largo.maximo) return null;
  if (INVISIBLES.test(limpio) || MARCAS_APILADAS.test(limpio)) return null;
  return LETRA_O_NUMERO.test(limpio) ? limpio : null;
}

/** El nombre tal como se guarda (espacios colapsados), o null si no sirve como nombre de una persona. */
export function leerNombrePersona(texto: string): string | null {
  const nombre = leerTextoVisible(texto, LARGO_NOMBRE);
  return nombre !== null && ALGUNA_LETRA.test(nombre) ? nombre : null;
}
