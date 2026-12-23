import { describe, expect, it } from 'vitest';

import { esperaParaVolver } from './reintento';

const MITAD = () => 0.5;

describe('esperaParaVolver', () => {
  it('espera cada vez más, hasta 30 segundos', () => {
    const esperas = [0, 1, 4, 20].map((n) => esperaParaVolver(1006, n, MITAD));
    expect(esperas).toEqual([750, 1_500, 12_000, 22_500]);
    expect(esperaParaVolver(1001, 20, () => 1)).toBe(30_000);
  });

  it('sin permiso no insiste, y con demasiadas pantallas abiertas espera minutos', () => {
    expect(esperaParaVolver(4403, 0, MITAD)).toBeNull();
    expect(esperaParaVolver(4400, 0, MITAD)).toBeNull();
    expect(esperaParaVolver(4429, 0, MITAD)).toBe(180_000);
  });

  it('con el token vencido vuelve a probar: la sesión lo renueva sola', () => {
    expect(esperaParaVolver(4401, 0, MITAD)).toBe(750);
  });
});
