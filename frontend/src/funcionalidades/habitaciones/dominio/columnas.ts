import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { Celda, FilaHoja } from './hoja';

/** Los títulos de la plantilla, en orden. */
export const ENCABEZADOS = ['Número', 'Piso', 'Tipo de habitación'] as const;

/** Lo que dice una fila del Excel sobre una habitación, sin revisar. */
export interface FilaEscrita {
  /** Su número en Excel: es como la persona la encuentra. */
  readonly fila: number;
  readonly numero: Celda;
  readonly tipo: string;
  readonly piso: string;
}

/** Sin tildes, mayúsculas ni signos: «N.º de Habitación» → «n de habitacion». */
const simple = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const TITULOS = {
  tipo: /^(tipo|categoria|clase)\b/,
  piso: /^(piso|planta|nivel|torre)\b/,
  numero: /^(numero|num|nro|no|n|habitacion|habitaciones|cuarto|room)\b/,
} as const;

const VACIA: Celda = { texto: '', esFecha: false };

/**
 * Busca las columnas por su título en la primera fila escrita, estén en el orden que estén: sirve la plantilla o la
 * lista que el hotel ya tenía.
 */
export function leerColumnas(
  hoja: readonly FilaHoja[],
): Resultado<readonly FilaEscrita[], 'sin-columnas' | 'sin-filas'> {
  const [titulos, ...filas] = hoja;
  if (!titulos) return fallo('sin-filas');
  const columna = (cual: keyof typeof TITULOS): number | undefined =>
    [...titulos.celdas].find(([, { texto }]) => TITULOS[cual].test(simple(texto)))?.[0];
  const [numero, tipo, piso] = [columna('numero'), columna('tipo'), columna('piso')];
  if (numero === undefined || tipo === undefined) return fallo('sin-columnas');
  const escritas = filas
    .map(({ fila, celdas }) => ({
      fila,
      numero: celdas.get(numero) ?? VACIA,
      tipo: celdas.get(tipo)?.texto ?? '',
      piso: (piso === undefined ? undefined : celdas.get(piso))?.texto ?? '',
    }))
    // Notas en otras columnas no son habitaciones.
    .filter((f) => f.numero.texto !== '' || f.tipo !== '' || f.piso !== '');
  return escritas.length === 0 ? fallo('sin-filas') : exito(escritas);
}
