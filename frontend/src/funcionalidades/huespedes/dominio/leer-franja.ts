import { type Documento, leerDocumento } from '@gesthor/dominio';

import type { DocumentoLeido } from './documento-leido';
import { esTarjeta, type Franja, franjaCuadra } from './franja';
import { comoSeEscribe, esMayor } from './nombres-leidos';

/** `AAMMDD`: quien se registra ya nació, así que un año que no ha llegado es del siglo pasado. */
function nacimientoCompleto(corto: string, hoy: Date): string {
  const siglo = Number(corto.slice(0, 2)) > hoy.getFullYear() % 100 ? '19' : '20';
  return siglo + corto;
}

const sinRelleno = (texto: string): string => texto.replace(/<+$/, '');

/** Número y nacimiento. La cédula digital lleva el de la persona al final; el del comienzo es el de la tarjeta. */
function datosDe(franja: Franja): { documento: Documento | null; nacio: string } | null {
  const [una = '', dos = ''] = franja;
  if (!esTarjeta(franja)) {
    if (!una.startsWith('P')) return null;
    return {
      documento: leerDocumento('pasaporte', sinRelleno(dos.slice(0, 9))),
      nacio: dos.slice(13, 19),
    };
  }
  const colombiana = /^I[A-Z<]COL/.test(una) && dos.slice(15, 18) === 'COL';
  const numero = sinRelleno(dos.slice(18, 29));
  if (!colombiana || !/^\d+$/.test(numero)) return null;
  return { documento: leerDocumento('cc', numero), nacio: dos.slice(0, 6) };
}

/** La cédula digital y el pasaporte de un adulto. Lo que no se usa se descarta aquí mismo. */
export function leerFranja(franja: Franja, hoy: Date): DocumentoLeido | null {
  if (!franjaCuadra(franja)) return null;
  const datos = datosDe(franja);
  if (!datos?.documento || !esMayor(nacimientoCompleto(datos.nacio, hoy), hoy)) return null;
  const renglon = esTarjeta(franja) ? (franja[2] ?? '') : (franja[0] ?? '').slice(5);
  const [primera = '', segunda = ''] = sinRelleno(renglon)
    .split('<<')
    .map((parte) => comoSeEscribe(parte.replaceAll('<', ' ')));
  if (!primera) return null;
  return {
    ...datos.documento,
    // Quien tiene un solo nombre lo lleva en el lugar de los apellidos.
    nombres: segunda || primera,
    apellidos: segunda ? primera : '',
    deFranja: true,
  };
}
