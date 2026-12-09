import { describe, expect, it } from 'vitest';
import { dividirRedondeando } from '../src/dinero/redondeo.js';

describe('dividirRedondeando', () => {
  it.each([
    // dividendo, divisor, mitad-alejada-de-cero, mitad-par, truncar
    [25n, 10n, 3n, 2n, 2n],
    [35n, 10n, 4n, 4n, 3n],
    [-25n, 10n, -3n, -2n, -2n],
    [-35n, 10n, -4n, -4n, -3n],
    [26n, 10n, 3n, 3n, 2n],
    [24n, 10n, 2n, 2n, 2n],
    [-26n, 10n, -3n, -3n, -2n],
    [-24n, 10n, -2n, -2n, -2n],
    [30n, 10n, 3n, 3n, 3n],
    [0n, 7n, 0n, 0n, 0n],
  ])('%s / %s', (dividendo, divisor, alejada, par, truncado) => {
    expect(dividirRedondeando(dividendo, divisor, 'mitad-alejada-de-cero')).toBe(alejada);
    expect(dividirRedondeando(dividendo, divisor, 'mitad-par')).toBe(par);
    expect(dividirRedondeando(dividendo, divisor, 'truncar')).toBe(truncado);
  });

  it('rechaza divisores no positivos (error de programación)', () => {
    expect(() => dividirRedondeando(1n, 0n, 'truncar')).toThrow(RangeError);
    expect(() => dividirRedondeando(1n, -2n, 'truncar')).toThrow(RangeError);
  });
});
