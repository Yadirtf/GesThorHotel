import { describe, expect, it } from 'vitest';
import { LimiteReportes } from '../../../src/compartido/infraestructura/observabilidad/limite-reportes';

describe('LimiteReportes', () => {
  it('deja pasar hasta el límite y se recarga con el tiempo', () => {
    const limite = new LimiteReportes(3);
    expect([1, 2, 3, 4].map(() => limite.permitir(0))).toEqual([true, true, true, false]);
    expect(limite.permitir(10_000)).toBe(false);
    expect(limite.permitir(20_000)).toBe(true);
    expect(limite.permitir(10 * 60_000)).toBe(true);
    expect([1, 2, 3].map(() => limite.permitir(10 * 60_000))).toEqual([true, true, false]);
  });
});
