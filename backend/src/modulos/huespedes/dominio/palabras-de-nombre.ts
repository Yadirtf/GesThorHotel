const MAXIMO_PALABRAS = 12;
const MINIMO_LETRAS = 3;

/**
 * Lo que se escribe para buscar a alguien por su nombre (#84), palabra por palabra. null si no alcanza: sin una de tres
 * letras saldría medio hotel, y con números no es un nombre sino un documento o un celular.
 */
export function palabrasDeNombre(texto: string): readonly string[] | null {
  // Se cuentan letras, no signos: una con tildes de sobra se queda en una al buscar.
  const palabras = texto.normalize('NFC').match(/[\p{L}\p{M}]+/gu) ?? [];
  const sirve =
    !/\p{N}/u.test(texto) &&
    palabras.length <= MAXIMO_PALABRAS &&
    palabras.some((palabra) => (palabra.match(/\p{L}/gu) ?? []).length >= MINIMO_LETRAS);
  return sirve ? palabras : null;
}
