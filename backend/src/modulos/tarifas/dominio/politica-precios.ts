import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorTarifas, errorTarifas } from './errores-tarifas';
import { leerPrecio } from './leer-precio';
import {
  type FallaPrecio,
  leerPorPersonas,
  mismoEsquema,
  mismoMonto,
  type PorPersonasPedido,
} from './precio-por-personas';
import { type CambioPrecio, MAXIMO_PRECIOS, type PorPersonas, type PrecioTipo } from './tarifario';

/** Un precio como llega: texto decimal exacto, o null para quitarlo. */
export interface PrecioPedido {
  readonly tipoId: string;
  readonly precio: string | null;
  /** null: fijo, a propósito. Sin él (una app anterior a #194), solo vale si el precio vigente es fijo. */
  readonly porPersonas?: PorPersonasPedido | null | undefined;
}
export interface PrecioLeido {
  readonly tipoId: string;
  readonly precio: Dinero | null;
  readonly porPersonas: PorPersonas | null;
  /** Quien lo pidió no dijo si cambia según las personas. */
  readonly sinDecirPersonas: boolean;
}

/** Los precios pedidos, válidos y sin repetir tipo. Marca a la vez todos los que tienen el mismo problema. */
export function leerPrecios(
  pedidos: readonly PrecioPedido[],
): Resultado<readonly PrecioLeido[], ErrorTarifas> {
  const distintos = new Set(pedidos.map((p) => p.tipoId)).size;
  if (pedidos.length < 1 || pedidos.length > MAXIMO_PRECIOS || distintos !== pedidos.length) {
    return fallo(errorTarifas('tarifa.precios_invalidos'));
  }
  const lecturas = pedidos.map(leerUno);
  const fallas = lecturas.flatMap(({ fallas: propias }, fila) =>
    propias.map(({ codigo, campo }) => ({ codigo, campo: `${fila}.${campo}` })),
  );
  const [primera] = fallas;
  if (primera) {
    const iguales = fallas.filter((f) => f.codigo === primera.codigo);
    return fallo(
      errorTarifas(
        primera.codigo,
        iguales.map((f) => f.campo),
      ),
    );
  }
  return exito(lecturas.map((l) => l.leido));
}

function leerUno({ tipoId, precio: texto, porPersonas: pedido }: PrecioPedido): {
  readonly leido: PrecioLeido;
  readonly fallas: readonly FallaPrecio[];
} {
  const precio = texto === null ? null : leerPrecio(texto);
  // Quitar el precio y a la vez decir cuánto vale por personas se contradice.
  const malo = precio === null && (texto !== null || Boolean(pedido));
  const personas = pedido ? leerPorPersonas(pedido, precio) : { valor: null, fallas: [] };
  return {
    leido: {
      tipoId,
      precio,
      porPersonas: personas.valor,
      sinDecirPersonas: pedido === undefined,
    },
    fallas: [
      ...(malo ? [{ codigo: 'tarifa.precio_invalido', campo: 'precio' } as const] : []),
      ...personas.fallas,
    ],
  };
}

/**
 * Una app abierta desde antes de #194 no sabe que un tipo cobra por personas y lo volvería fijo sin que nadie lo
 * viera: se rechaza. `vigentes` va en orden: rige el primero que tenga precio para el tipo.
 */
export function olvidaPersonas(
  leidos: readonly PrecioLeido[],
  ...vigentes: readonly (readonly PrecioTipo[])[]
): ErrorTarifas | null {
  const campos = leidos.flatMap((l, fila) => {
    const vigente = vigentes.map((lista) => precioDe(l.tipoId, lista)).find((p) => p !== null);
    return l.sinDecirPersonas && l.precio && vigente?.porPersonas ? [`${fila}.precio`] : [];
  });
  return campos.length > 0 ? errorTarifas('tarifa.cobra_por_personas', campos) : null;
}

/** Solo los que de verdad cambian, cada uno con lo que había. */
export function cambiosDePrecio(
  pedidos: readonly PrecioLeido[],
  actuales: readonly PrecioTipo[],
): readonly CambioPrecio[] {
  return pedidos.flatMap(({ tipoId, precio, porPersonas }) => {
    const previo = precioDe(tipoId, actuales);
    const anterior = previo?.precio ?? null;
    const porPersonasAnterior = previo?.porPersonas ?? null;
    return mismoMonto(anterior, precio) && mismoEsquema(porPersonasAnterior, porPersonas)
      ? []
      : [{ tipoId, anterior, precio, porPersonasAnterior, porPersonas }];
  });
}

/** La lista como queda después de los cambios. */
export function aplicarCambios(
  actuales: readonly PrecioTipo[],
  cambios: readonly CambioPrecio[],
): readonly PrecioTipo[] {
  const tocados = new Set(cambios.map((c) => c.tipoId));
  return [...actuales.filter((p) => !tocados.has(p.tipoId)), ...preciosPuestos(cambios)];
}

/** Los cambios que ponen un precio, sin los que lo quitan. */
export const preciosPuestos = (cambios: readonly CambioPrecio[]): readonly PrecioTipo[] =>
  cambios.flatMap(({ tipoId, precio, porPersonas }) =>
    precio ? [{ tipoId, precio, porPersonas }] : [],
  );

export const precioDe = (tipoId: string, precios: readonly PrecioTipo[]): PrecioTipo | null =>
  precios.find((p) => p.tipoId === tipoId) ?? null;
