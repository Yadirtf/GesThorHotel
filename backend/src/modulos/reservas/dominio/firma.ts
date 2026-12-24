import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';
import { type ErrorReserva, errorReserva } from './errores-reserva';

/** El recuadro donde se firma, igual en todos los equipos. */
export const ANCHO_FIRMA = 1000;
export const ALTO_FIRMA = 500;
export const MAXIMO_TRAZOS = 64;
export const MAXIMO_PUNTOS = 1500;
/** Menos que esto es un toque por accidente. */
const MINIMO_PUNTOS = 8;
const MINIMO_TAMANO = 50;
/** Nombres y apellidos de una ficha, con el espacio. */
export const LARGO_NOMBRE_ESCRITO = { minimo: 2, maximo: 161 } as const;

/** Solo el dibujo: sin tiempos ni presión no se puede reconocer a nadie por cómo firma (ADR-0032). */
export type Firma =
  /** Cada trazo es x, y, x, y… */
  | { readonly tipo: 'trazo'; readonly trazos: readonly (readonly number[])[] }
  | { readonly tipo: 'nombre'; readonly nombre: string };

export function leerFirma(firma: Firma): Resultado<Firma, ErrorReserva> {
  if (firma.tipo === 'nombre') {
    const nombre = leerTextoVisible(firma.nombre.normalize('NFC'), LARGO_NOMBRE_ESCRITO);
    return nombre && /\p{L}/u.test(nombre)
      ? exito({ tipo: 'nombre', nombre })
      : fallo(errorReserva('firma.nombre_invalido'));
  }
  const { trazos } = firma;
  const equis = trazos.flatMap((t) => t.filter((_, i) => i % 2 === 0));
  const yes = trazos.flatMap((t) => t.filter((_, i) => i % 2 === 1));
  const cabe =
    trazos.length <= MAXIMO_TRAZOS &&
    equis.length <= MAXIMO_PUNTOS &&
    trazos.every((t) => t.length > 0 && t.length % 2 === 0) &&
    dentro(equis, ANCHO_FIRMA) &&
    dentro(yes, ALTO_FIRMA);
  if (!cabe) return fallo(errorReserva('firma.trazo_invalido'));
  const seVe =
    equis.length >= MINIMO_PUNTOS && Math.max(extension(equis), extension(yes)) >= MINIMO_TAMANO;
  return seVe ? exito({ tipo: 'trazo', trazos }) : fallo(errorReserva('firma.trazo_vacio'));
}

const dentro = (valores: readonly number[], maximo: number): boolean =>
  valores.every((v) => Number.isInteger(v) && v >= 0 && v <= maximo);
const extension = (valores: readonly number[]): number =>
  Math.max(...valores) - Math.min(...valores);

export const mismaFirma = (a: Firma, b: Firma): boolean =>
  a.tipo === 'nombre'
    ? b.tipo === 'nombre' && a.nombre === b.nombre
    : b.tipo === 'trazo' && JSON.stringify(a.trazos) === JSON.stringify(b.trazos);
