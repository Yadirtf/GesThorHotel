import { leerDocumento, type TipoDocumento } from '@gesthor/dominio';

import { leerFranja } from './leer-franja';
import { comoSeEscribe, esMayor } from './nombres-leidos';

/** Lo único que se usa de un documento leído con la cámara. */
export interface DocumentoLeido {
  readonly tipo: TipoDocumento;
  readonly numero: string;
  readonly nombres: string;
  readonly apellidos: string;
  /** Salió de la franja `<<<`, que no trae tildes ni eñes y corta los nombres largos. */
  readonly deFranja: boolean;
}

const MARCA = 'PubDSK_';

/** Un campo de ancho fijo, relleno con bytes en cero. null si trae algo que no es de un nombre. */
function nombreEn(codigo: string, desde: number, hasta: number): string | null {
  const texto = codigo
    .slice(desde, hasta)
    .split('\0', 1)
    .join('')
    .split(' ')
    .filter(Boolean)
    .join(' ');
  return /^[\p{L} .'-]*$/u.test(texto) ? texto : null;
}

/**
 * El código de barras del reverso de la cédula amarilla. La Registraduría no publica su forma: estas posiciones son las
 * que usan los lectores conocidos, así que ante cualquier duda no se lee. La huella y lo demás que trae se descartan
 * aquí mismo.
 */
function leerCodigoCedula(codigo: string, hoy: Date): DocumentoLeido | null {
  if (!codigo.slice(0, 48).includes(MARCA)) return null;
  const cifras = codigo.slice(48, 58);
  const documento = /^\d{10}$/.test(cifras) ? leerDocumento('cc', cifras.replace(/^0+/, '')) : null;
  const partes = [
    nombreEn(codigo, 104, 127),
    nombreEn(codigo, 127, 150),
    nombreEn(codigo, 58, 81),
    nombreEn(codigo, 81, 104),
  ];
  if (!documento || !esMayor(codigo.slice(152, 160), hoy)) return null;
  if (partes.includes(null) || !partes[0] || !partes[2]) return null;
  const unir = (desde: number) =>
    comoSeEscribe(
      partes
        .slice(desde, desde + 2)
        .filter(Boolean)
        .join(' '),
    );
  return {
    ...{ tipo: 'cc', numero: documento.numero },
    ...{ nombres: unir(0), apellidos: unir(2) },
    deFranja: false,
  };
}

/** La franja llega con un salto entre renglones. El código de barras también puede traer ese byte, entre otros. */
export const pareceFranja = (codigo: string): boolean =>
  /^[A-Z0-9<]+(?:\n[A-Z0-9<]+){1,2}$/.test(codigo);

/** Lo que ve la cámara: la franja o el código de barras. */
export const leerDocumentoDe = (codigo: string, hoy = new Date()): DocumentoLeido | null =>
  pareceFranja(codigo) ? leerFranja(codigo.split('\n'), hoy) : leerCodigoCedula(codigo, hoy);
