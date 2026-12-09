/**
 * Cómo se redondea una división de centavos que no da exacta.
 * - `mitad-alejada-de-cero`: 0,5 sube en valor absoluto (redondeo comercial; el de la DIAN).
 * - `mitad-par`: 0,5 va al par más cercano (bancario; no acumula sesgo en series largas).
 * - `truncar`: descarta la fracción, hacia cero.
 */
export type ModoRedondeo = 'mitad-alejada-de-cero' | 'mitad-par' | 'truncar';

export const REDONDEO_POR_DEFECTO: ModoRedondeo = 'mitad-alejada-de-cero';

/** Divide enteros exactos y redondea el cociente según el modo. El divisor debe ser positivo. */
export function dividirRedondeando(dividendo: bigint, divisor: bigint, modo: ModoRedondeo): bigint {
  if (divisor <= 0n) throw new RangeError('El divisor debe ser positivo');
  const cociente = dividendo / divisor;
  const resto = dividendo % divisor;
  if (resto === 0n || modo === 'truncar') return cociente;
  const paso = dividendo < 0n ? -1n : 1n;
  const dobleResto = resto < 0n ? -2n * resto : 2n * resto;
  if (dobleResto > divisor) return cociente + paso;
  if (dobleResto < divisor) return cociente;
  if (modo === 'mitad-par' && cociente % 2n === 0n) return cociente;
  return cociente + paso;
}
