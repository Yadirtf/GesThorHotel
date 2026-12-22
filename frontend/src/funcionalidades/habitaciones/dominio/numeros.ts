import { exito, fallo, type Resultado } from '@gesthor/dominio';

import { MAXIMO_LOTE } from './inventario';

const FORMATO = /^[A-Z0-9ÁÉÍÓÚÜÑ]+(?:[ -][A-Z0-9ÁÉÍÓÚÜÑ]+)*$/;
const LARGO_NUMERO = 20;
export const ERROR_NUMERO =
  'Escribe el número con letras, números, espacios o guiones, hasta 20 caracteres.';

/** Como la API lo guarda: mayúsculas y sin espacios de más. null si no sirve. */
export function leerNumero(texto: string): string | null {
  const numero = texto.normalize('NFC').trim().replace(/ +/g, ' ').toLocaleUpperCase('es-CO');
  return numero.length <= LARGO_NUMERO && FORMATO.test(numero) ? numero : null;
}

/** «A-101» → comienzo «A-» y cifras «101». Hasta 9 cifras: más no es un número de habitación. */
function partir(numero: string): { comienzo: string; cifras: string } | null {
  const partes = /^(.*?)(\d{1,9})$/.exec(numero);
  return partes ? { comienzo: partes[1] ?? '', cifras: partes[2] ?? '' } : null;
}

export interface ErroresRango {
  readonly desde?: string;
  readonly hasta?: string;
}

/**
 * Los números de un rango: 101–110, A1–A8 o 001–010 (conserva los ceros). Sin «hasta» es una sola habitación,
 * que no necesita terminar en cifra («SUITE»).
 */
export function expandirRango(
  desde: string,
  hasta: string,
): Resultado<readonly string[], ErroresRango> {
  const primero = leerNumero(desde);
  if (primero === null) return fallo({ desde: ERROR_NUMERO });
  if (hasta.trim() === '') return exito([primero]);
  const ultimo = leerNumero(hasta);
  if (ultimo === null) return fallo({ hasta: ERROR_NUMERO });
  const [a, b] = [partir(primero), partir(ultimo)];
  if (!a || !b || a.comienzo !== b.comienzo) {
    return fallo({ hasta: 'Los dos deben empezar igual y terminar en número: de A1 a A8.' });
  }
  const cantidad = Number(b.cifras) - Number(a.cifras) + 1;
  if (cantidad < 1) return fallo({ hasta: '«Hasta» debe ser mayor que «Desde».' });
  if (cantidad > MAXIMO_LOTE) {
    return fallo({ hasta: `Agrega hasta ${MAXIMO_LOTE} por vez. Las demás van en otro paso.` });
  }
  const numeros = Array.from({ length: cantidad }, (_, i) => sumar(a, i));
  // 01–100 o 001–10: los ceros no cuadran y el último no sería el que se escribió.
  return numeros.at(-1) === ultimo
    ? exito(numeros)
    : fallo({ hasta: 'Escribe los dos con la misma cantidad de cifras: de 001 a 010.' });
}

const sumar = ({ comienzo, cifras }: { comienzo: string; cifras: string }, n: number): string =>
  comienzo + String(Number(cifras) + n).padStart(cifras.length, '0');

/** El que sigue: 110 → 111. null si no termina en cifra. */
export function siguienteNumero(numero: string): string | null {
  const partes = partir(numero);
  return partes ? sumar(partes, 1) : null;
}

/** El número al final de un nombre: «Piso 2» → 2. */
const cifraDe = (nombre: string): string | null => /(\d{1,3})$/.exec(nombre.trim())?.[1] ?? null;

/** Con qué número empezar en un piso: el que sigue a los que ya tiene o, si es nuevo, 201 para «Piso 2». */
export function sugerirDesde(
  nombrePiso: string,
  enElPiso: readonly string[],
  usados: ReadonlySet<string>,
): string {
  const ultimo = [...enElPiso].sort(ordenNatural).at(-1);
  const cifra = cifraDe(nombrePiso);
  const sugerido = ultimo ? siguienteNumero(ultimo) : cifra ? `${cifra}01` : null;
  return sugerido !== null && !usados.has(sugerido) && leerNumero(sugerido) ? sugerido : '';
}

export interface LoteHecho {
  readonly nombrePiso: string;
  readonly desde: string;
  readonly hasta: string;
}

/** Lo mismo, un piso más arriba: «Piso 1» de 101 a 110 → «Piso 2» de 201 a 210. null si no es claro. */
export function siguientePiso({ nombrePiso, desde, hasta }: LoteHecho): LoteHecho | null {
  const cifra = cifraDe(nombrePiso);
  if (cifra === null || cifra.startsWith('0')) return null;
  const nueva = String(Number(cifra) + 1);
  const subir = (numero: string): string | null =>
    numero === '' ? '' : numero.startsWith(cifra) ? nueva + numero.slice(cifra.length) : null;
  const [d, h] = [subir(desde), subir(hasta)];
  if (d === null || h === null) return null;
  return { nombrePiso: nombrePiso.trim().slice(0, -cifra.length) + nueva, desde: d, hasta: h };
}

const NATURAL = new Intl.Collator('es-CO', { numeric: true });
export const ordenNatural = (a: string, b: string): number => NATURAL.compare(a, b);
