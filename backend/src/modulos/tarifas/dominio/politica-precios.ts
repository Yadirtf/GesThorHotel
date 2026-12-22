import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorTarifas, errorTarifas } from './errores-tarifas';
import {
  type CambioPrecio,
  MAXIMO_PRECIOS,
  PRECIO_MAXIMO_PESOS,
  PRECIO_MINIMO_PESOS,
  type PrecioTipo,
} from './tarifario';

/** Un precio como llega: texto decimal exacto, o null para quitarlo. */
export interface PrecioPedido {
  readonly tipoId: string;
  readonly precio: string | null;
}
interface PrecioLeido {
  readonly tipoId: string;
  readonly precio: Dinero | null;
}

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

/** Los precios pedidos, válidos y sin repetir tipo. Marca todos los malos a la vez. */
export function leerPrecios(
  pedidos: readonly PrecioPedido[],
): Resultado<readonly PrecioLeido[], ErrorTarifas> {
  const distintos = new Set(pedidos.map((p) => p.tipoId)).size;
  if (pedidos.length < 1 || pedidos.length > MAXIMO_PRECIOS || distintos !== pedidos.length) {
    return fallo(errorTarifas('tarifa.precios_invalidos'));
  }
  const leidos = pedidos.map(({ tipoId, precio }) => ({
    tipoId,
    precio: precio === null ? null : leerPrecio(precio),
  }));
  const malos = leidos.flatMap((l, i) =>
    l.precio === null && pedidos[i]?.precio !== null ? [i] : [],
  );
  return malos.length > 0 ? fallo(errorTarifas('tarifa.precio_invalido', malos)) : exito(leidos);
}

/** Solo los que de verdad cambian, cada uno con el precio que tenía. */
export function cambiosDePrecio(
  pedidos: readonly PrecioLeido[],
  actuales: readonly PrecioTipo[],
): readonly CambioPrecio[] {
  return pedidos.flatMap(({ tipoId, precio }) => {
    const anterior = precioDe(tipoId, actuales);
    return mismoPrecio(anterior, precio) ? [] : [{ tipoId, anterior, precio }];
  });
}

/** La lista como queda después de los cambios. */
export function aplicarCambios(
  actuales: readonly PrecioTipo[],
  cambios: readonly CambioPrecio[],
): readonly PrecioTipo[] {
  const tocados = new Set(cambios.map((c) => c.tipoId));
  return [
    ...actuales.filter((p) => !tocados.has(p.tipoId)),
    ...cambios.flatMap(({ tipoId, precio }) => (precio ? [{ tipoId, precio }] : [])),
  ];
}

export const precioDe = (tipoId: string, precios: readonly PrecioTipo[]): Dinero | null =>
  precios.find((p) => p.tipoId === tipoId)?.precio ?? null;

const mismoPrecio = (a: Dinero | null, b: Dinero | null): boolean =>
  a === null || b === null ? a === b : a.esIgualA(b);
