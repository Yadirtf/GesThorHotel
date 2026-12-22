import { Dinero } from '@gesthor/dominio';
import { PRECIO_MAXIMO_PESOS, PRECIO_MINIMO_PESOS } from './tarifario';

const MINIMO = Dinero.dePesos(PRECIO_MINIMO_PESOS);
const MAXIMO = Dinero.dePesos(PRECIO_MAXIMO_PESOS);

/** Pesos enteros dentro de los límites, o null. */
export function leerPrecio(texto: string): Dinero | null {
  const leido = Dinero.deTextoNoNegativo(texto);
  if (!leido.ok) return null;
  const precio = leido.valor;
  const entero = precio.redondearAPesos().esIgualA(precio);
  return entero && !precio.esMenorQue(MINIMO) && !precio.esMayorQue(MAXIMO) ? precio : null;
}
