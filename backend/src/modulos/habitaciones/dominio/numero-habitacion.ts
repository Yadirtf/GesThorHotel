export const LARGO_NUMERO = 20;

/** Letras y cifras del español, con un espacio o un guion entre partes: «101», «A-12», «CABAÑA 3». */
const FORMATO = /^[A-Z0-9ÁÉÍÓÚÜÑ]+(?:[ -][A-Z0-9ÁÉÍÓÚÜÑ]+)*$/;

/**
 * El número como va en la puerta y como se guarda: mayúsculas, espacios colapsados y tildes compuestas, para que
 * «101a» y «101A» sean la misma habitación. null si no sirve. «0101» y «101» sí son distintas.
 */
export function leerNumeroHabitacion(texto: string): string | null {
  const numero = texto.normalize('NFC').trim().replace(/ +/g, ' ').toLocaleUpperCase('es-CO');
  return numero.length <= LARGO_NUMERO && FORMATO.test(numero) ? numero : null;
}

const NATURAL = new Intl.Collator('es-CO', { numeric: true });

/** Orden de las personas: la 2 antes que la 10 y «Piso 2» antes que «Piso 10». */
export const ordenNatural = (a: string, b: string): number => NATURAL.compare(a, b);
