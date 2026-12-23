import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { Celda, ErrorArchivo, FilaHoja } from '../../dominio/hoja';
import { abrirLibro, elementos } from './abrir-libro';
import { type Formato, leerFormatos } from './leer-formatos';
import { MAXIMO_CELDA } from './topes';

/** Filas con algo escrito y columnas que se miran. La sede admite 500 habitaciones: sobra. */
export const MAXIMO_FILAS = 1_000;
const MAXIMO_COLUMNAS = 20;

/** El texto de un elemento con formato: sus partes juntas, sin la guía de pronunciación. */
const textoDe = (raiz: Element | undefined): string =>
  raiz
    ? elementos(raiz, 't')
        .filter((t) => t.parentElement?.localName !== 'rPh')
        .map((t) => t.textContent)
        .join('')
    : '';

/** «C7» → 2. null si la celda no dice dónde está. */
function columnaDe(celda: Element): number | null {
  const letras = /^([A-Z]{1,3})\d+$/.exec(celda.getAttribute('r') ?? '')?.[1];
  if (!letras) return null;
  return Array.from(letras).reduce((n, letra) => n * 26 + letra.charCodeAt(0) - 64, 0) - 1;
}

/** Un número como lo muestra Excel: 101, 1.5 o 001. */
function numeroVisto(crudo: string, formato: Formato): Celda {
  const numero = Number(crudo);
  const texto = crudo === '' || !Number.isFinite(numero) ? crudo : String(numero);
  if (formato === 'fecha') return { texto, esFecha: true };
  return { texto: formato ? texto.padStart(formato.ceros, '0') : texto, esFecha: false };
}

function leerCompleta(
  celda: Element,
  textos: readonly string[],
  formatos: readonly Formato[],
): Celda {
  const valor = elementos(celda, 'v')[0]?.textContent ?? '';
  switch (celda.getAttribute('t')) {
    case 's':
      return { texto: textos[Number(valor)] ?? '', esFecha: false };
    case 'inlineStr':
      return { texto: textoDe(elementos(celda, 'is')[0]), esFecha: false };
    case 'd':
      return { texto: valor, esFecha: true };
    case 'str':
    case 'b':
    case 'e':
      // Una fórmula nunca se ejecuta: vale el resultado que Excel dejó guardado.
      return { texto: valor, esFecha: false };
    default:
      return numeroVisto(valor, formatos[Number(celda.getAttribute('s') ?? 0)] ?? null);
  }
}

function leerCelda(...datos: Parameters<typeof leerCompleta>): Celda {
  const { texto, esFecha } = leerCompleta(...datos);
  return { texto: texto.slice(0, MAXIMO_CELDA), esFecha };
}

/** Los textos que las celdas citan por su posición. */
const leerTextos = (textos: Document | undefined): readonly string[] =>
  Array.from(textos?.documentElement.children ?? [])
    .filter((e) => e.localName === 'si')
    .map(textoDe);

/** Las filas con algo escrito en la primera hoja de un .xlsx. */
export function leerHoja(bytes: Uint8Array): Resultado<readonly FilaHoja[], ErrorArchivo> {
  const libro = abrirLibro(bytes);
  if (!libro.ok) return libro;
  const { hoja, estilos } = libro.valor;
  const textos = leerTextos(libro.valor.textos);
  const formatos = leerFormatos(estilos);
  const filas: FilaHoja[] = [];
  let anterior = 0;
  for (const fila of Array.from(elementos(hoja, 'sheetData')[0]?.children ?? [])) {
    const numero = Number(fila.getAttribute('r') ?? anterior + 1);
    anterior = numero;
    const celdas = leerCeldas(fila, textos, formatos);
    if (celdas.size === 0) continue;
    if (filas.length === MAXIMO_FILAS) return fallo('muy-grande');
    filas.push({ fila: numero, celdas });
  }
  return exito(filas);
}

function leerCeldas(
  fila: Element,
  textos: readonly string[],
  formatos: readonly Formato[],
): ReadonlyMap<number, Celda> {
  const celdas = new Map<number, Celda>();
  let siguiente = 0;
  for (const elemento of Array.from(fila.children)) {
    const columna = columnaDe(elemento) ?? siguiente;
    siguiente = columna + 1;
    if (columna >= MAXIMO_COLUMNAS) break;
    const celda = leerCelda(elemento, textos, formatos);
    if (celda.texto.trim() !== '') celdas.set(columna, celda);
  }
  return celdas;
}
