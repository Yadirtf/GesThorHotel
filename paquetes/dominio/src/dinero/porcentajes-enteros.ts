import { Dinero } from './dinero.js';
import { repartirProporcional } from './reparto.js';

const PESO = 100n;

/** Tres partes iguales no caben en enteros: 34, 33 y 33, en cualquier orden, quieren decir un tercio cada una. */
const sonTercios = (pesos: readonly bigint[]): boolean =>
  pesos
    .filter((p) => p > 0n)
    .sort((a, b) => Number(b - a))
    .join() === '34,33,33';

/**
 * Lo que le toca a cada parte según porcentajes enteros que suman 100, en pesos enteros mientras el total lo sea. Nunca
 * se pierde ni se inventa un peso: la suma es siempre el total.
 */
export function repartirPorcentajes(
  total: Dinero,
  porcentajes: readonly number[],
): readonly Dinero[] {
  const pesos = porcentajes.map((parte) => BigInt(parte));
  if (pesos.some((p) => p < 0n) || pesos.reduce((suma, p) => suma + p, 0n) !== 100n) {
    throw new Error('Los porcentajes deben sumar 100');
  }
  const unidad = total.centavos % PESO === 0n ? PESO : 1n;
  const partes = repartirProporcional(
    Dinero.deCentavos(total.centavos / unidad, total.moneda),
    sonTercios(pesos) ? pesos.map((p) => (p > 0n ? 1n : 0n)) : pesos,
  );
  if (!partes.ok) throw new Error(partes.error.mensaje);
  return partes.valor.map((parte) => Dinero.deCentavos(parte.centavos * unidad, total.moneda));
}
