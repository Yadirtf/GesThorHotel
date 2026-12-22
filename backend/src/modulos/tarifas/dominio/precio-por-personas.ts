import type { Dinero } from '@gesthor/dominio';
import type { CodigoErrorTarifas } from './errores-tarifas';
import { leerPrecio } from './leer-precio';
import type { PorPersonas, PrecioTipo } from './tarifario';

/** El tipo más grande es de 20 personas: incluirlas a todas sería un precio fijo. */
const MAXIMO_INCLUIDAS = 19;

/** Como llega, sin validar. */
export interface PorPersonasPedido {
  readonly una: string | null;
  readonly adicional: { readonly incluidas: number; readonly precio: string } | null;
}
export interface FallaPrecio {
  readonly codigo: CodigoErrorTarifas;
  /** Ruta del dato dentro del precio pedido. */
  readonly campo: string;
}

/** Lo que vale la noche si entran `personas`. Quien llama ya comprobó que caben. */
export function precioPara(personas: number, { precio, porPersonas }: PrecioTipo): Dinero {
  if (personas === 1 && porPersonas?.una) return porPersonas.una;
  const adicional = porPersonas?.adicional;
  if (!adicional || personas <= adicional.incluidas) return precio;
  return precio.sumar(adicional.precio.multiplicar(BigInt(personas - adicional.incluidas)));
}

/** El esquema leído, o todo lo que tiene mal. `precio` es null si el principal no se pudo leer. */
export function leerPorPersonas(
  pedido: PorPersonasPedido,
  precio: Dinero | null,
): { readonly valor: PorPersonas | null; readonly fallas: readonly FallaPrecio[] } {
  const una = pedido.una === null ? null : leerPrecio(pedido.una);
  const adicional = pedido.adicional && leerPrecio(pedido.adicional.precio);
  const incluidas = pedido.adicional?.incluidas ?? null;
  const reglas: readonly (readonly [boolean, CodigoErrorTarifas, string])[] = [
    [pedido.una === null && pedido.adicional === null, 'tarifa.personas_vacias', 'porPersonas'],
    [pedido.una !== null && una === null, 'tarifa.precio_invalido', 'porPersonas.una'],
    [una !== null && incluidas === 1, 'tarifa.una_repetida', 'porPersonas.una'],
    [
      una !== null && incluidas !== 1 && precio !== null && !una.esMenorQue(precio),
      'tarifa.una_no_menor',
      'porPersonas.una',
    ],
    [
      incluidas !== null && !esIncluidas(incluidas),
      'tarifa.incluidas_invalidas',
      'porPersonas.adicional.incluidas',
    ],
    [
      pedido.adicional !== null && adicional === null,
      'tarifa.precio_invalido',
      'porPersonas.adicional.precio',
    ],
  ];
  const fallas = reglas.flatMap(([falla, codigo, campo]) => (falla ? [{ codigo, campo }] : []));
  if (fallas.length > 0) return { valor: null, fallas };
  return {
    valor: {
      una,
      adicional: adicional && incluidas ? { incluidas, precio: adicional } : null,
    },
    fallas,
  };
}

const esIncluidas = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= MAXIMO_INCLUIDAS;

export function mismoEsquema(a: PorPersonas | null, b: PorPersonas | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    mismoMonto(a.una, b.una) &&
    a.adicional?.incluidas === b.adicional?.incluidas &&
    mismoMonto(a.adicional?.precio ?? null, b.adicional?.precio ?? null)
  );
}

export const mismoMonto = (a: Dinero | null, b: Dinero | null): boolean =>
  a === null || b === null ? a === b : a.esIgualA(b);
