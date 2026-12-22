import { Dinero, formatearDinero } from '@gesthor/dominio';

/**
 * Pesos que se están escribiendo: solo cifras, como texto. Nunca pasan por number; se vuelven `Dinero` al leerlos.
 */
const MAXIMO_CIFRAS = 9;

const limpiar = (texto: string): string =>
  texto
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, MAXIMO_CIFRAS);

/** Lo que queda al teclear: los puntos los pone la app, así que cualquier signo se ignora. */
export const cifrasDe = (texto: string): string => limpiar(texto);

/** Al pegar «$ 120.000,00» o «120000.00», los centavos no son miles. */
export const cifrasPegadas = (texto: string): string =>
  limpiar(texto.replace(/\D+$/, '').replace(/[.,]\d{1,2}$/, ''));

/** «120000» se ve «120.000». */
export const conMiles = (cifras: string): string => cifras.replace(/\B(?=(\d{3})+$)/g, '.');

export const dineroDe = (cifras: string): Dinero | null =>
  /^\d+$/.test(cifras) ? Dinero.dePesos(BigInt(cifras)) : null;

/** De un monto guardado a lo que se escribe en el campo. */
export const cifrasDeDinero = (dinero: Dinero): string => (dinero.centavos / 100n).toString();

/** «$ 120.000» con espacio que no se parte: el signo nunca queda solo al final de una línea. */
export const textoDinero = (dinero: Dinero): string =>
  formatearDinero(dinero).replace(/\s/g, '\u00a0');

/** Dónde queda el cursor para que tenga a su derecha las mismas cifras que antes de poner los puntos. */
export function posicionCon(cifrasDerecha: number, texto: string): number {
  let posicion = texto.length;
  for (let faltan = cifrasDerecha; faltan > 0 && posicion > 0; posicion--) {
    if (texto.charAt(posicion - 1) !== '.') faltan--;
  }
  // Junto a un punto queda antes de él: así borrar quita una cifra y no se atasca en el punto.
  return cifrasDerecha > 0 && texto.charAt(posicion - 1) === '.' ? posicion - 1 : posicion;
}
