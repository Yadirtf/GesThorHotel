import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { strFromU8, unzipSync } from 'fflate';

import type { ErrorArchivo } from '../../dominio/hoja';
import { MAXIMO_ABIERTO, MAXIMO_ARCHIVO } from './topes';

const ZIP = [0x50, 0x4b, 0x03, 0x04];
/** Contenedor viejo de Office: un .xls, o un .xlsx con contraseña. */
const OFFICE = [0xd0, 0xcf, 0x11, 0xe0];
const empiezaCon = (bytes: Uint8Array, firma: readonly number[]) =>
  firma.every((byte, i) => bytes[i] === byte);
const CON_CLAVE = Array.from('EncryptedPackage', (letra) => `${letra}\0`).join('');

class LibroMuyGrande extends Error {}

/** Las partes de texto del libro que se piden; lo demás (macros, imágenes) ni se descomprime. */
function abrirPartes(bytes: Uint8Array, nombres: readonly string[]): ReadonlyMap<string, Document> {
  let abierto = 0;
  const vistas = new Set<string>();
  const partes = unzipSync(bytes, {
    filter: ({ name, size, originalSize }) => {
      if (!nombres.includes(name)) return false;
      // Un nombre repetido solo sirve para esconder una parte detrás de otra.
      if (vistas.has(name)) throw new Error('Parte repetida');
      vistas.add(name);
      abierto += Math.max(size, originalSize);
      if (abierto > MAXIMO_ABIERTO) throw new LibroMuyGrande();
      return true;
    },
  });
  return new Map(Object.entries(partes).map(([nombre, parte]) => [nombre, aXml(parte)]));
}

function aXml(parte: Uint8Array): Document {
  const texto = strFromU8(parte);
  // Ningún programa de hojas de cálculo lo escribe, y con él se arman bombas de entidades.
  if (/<!DOCTYPE/i.test(texto)) throw new Error('XML con DOCTYPE');
  const xml = new DOMParser().parseFromString(texto, 'application/xml');
  if (xml.getElementsByTagName('parsererror').length > 0) throw new Error('XML dañado');
  return xml;
}

/** Los elementos con ese nombre, sin importar el prefijo que use el programa que lo escribió. */
export const elementos = (raiz: Document | Element, nombre: string): readonly Element[] =>
  Array.from(raiz.getElementsByTagNameNS('*', nombre));

export interface LibroAbierto {
  readonly hoja: Document;
  readonly textos: Document | undefined;
  readonly estilos: Document | undefined;
}

const LIBRO = 'xl/workbook.xml';
const RELACIONES = 'xl/_rels/workbook.xml.rels';
const TEXTOS = 'xl/sharedStrings.xml';
const ESTILOS = 'xl/styles.xml';

/** La primera hoja a la vista, con lo que hace falta para leerla. */
export function abrirLibro(bytes: Uint8Array): Resultado<LibroAbierto, ErrorArchivo> {
  if (bytes.length > MAXIMO_ARCHIVO) return fallo('muy-grande');
  if (empiezaCon(bytes, OFFICE)) {
    return fallo(strFromU8(bytes, true).includes(CON_CLAVE) ? 'ilegible' : 'no-es-excel');
  }
  if (!empiezaCon(bytes, ZIP)) return fallo('no-es-excel');
  try {
    const partes = abrirPartes(bytes, [LIBRO, RELACIONES]);
    const [libro, relaciones] = [partes.get(LIBRO), partes.get(RELACIONES)];
    // Un .docx o un .zip cualquiera también empieza como zip.
    if (!libro || !relaciones) return fallo('no-es-excel');
    const ruta = rutaPrimeraHoja(libro, relaciones);
    const contenido = abrirPartes(bytes, [ruta, TEXTOS, ESTILOS]);
    const hoja = contenido.get(ruta);
    if (!hoja) return fallo('ilegible');
    return exito({ hoja, textos: contenido.get(TEXTOS), estilos: contenido.get(ESTILOS) });
  } catch (causa) {
    return fallo(causa instanceof LibroMuyGrande ? 'muy-grande' : 'ilegible');
  }
}

function rutaPrimeraHoja(libro: Document, relaciones: Document): string {
  const visible = elementos(libro, 'sheet').find((h) => !h.getAttribute('state')?.match(/hidden/i));
  const id = Array.from(visible?.attributes ?? []).find((a) => a.localName === 'id')?.value;
  const destino = elementos(relaciones, 'Relationship')
    .find((r) => r.getAttribute('Id') === id)
    ?.getAttribute('Target');
  if (!destino) throw new Error('El libro no tiene hojas a la vista');
  return destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`;
}
