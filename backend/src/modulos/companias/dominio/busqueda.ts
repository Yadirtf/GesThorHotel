/** Qué buscar: las que tengan todas las palabras en el nombre o, si parece un NIT, las que empiecen por él. Nada: todas. */
export interface Busqueda {
  readonly nit: string | null;
  readonly palabras: readonly string[];
}

const COMO_NIT = /^[\d.\s]+(?:-\d?)?$/;
const MAXIMO_PALABRAS = 12;

/** «900.373.913-4» parece un NIT y «360» puede ser «360 Viajes»; «Hotel 33» solo es un nombre. El dígito de verificación no se guarda, así que sobra. */
export function leerBusqueda(texto: string): Busqueda {
  const limpio = texto.trim();
  const nit = COMO_NIT.test(limpio) ? (limpio.split('-')[0] ?? '').replace(/\D/g, '') : '';
  const palabras = (limpio.normalize('NFC').match(/[\p{L}\p{M}\p{Nd}]+/gu) ?? []).filter(
    (palabra) => /[\p{L}\p{Nd}]/u.test(palabra),
  );
  return { nit: nit || null, palabras: palabras.slice(0, MAXIMO_PALABRAS) };
}
