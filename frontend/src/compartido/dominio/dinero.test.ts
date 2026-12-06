import { describe, expect, it } from 'vitest';

import {
  dineroDesdeCentavos,
  dineroDesdePesos,
  dineroDesdeTexto,
  formatearDinero,
  multiplicarDinero,
  restarDinero,
  sonIgualesDinero,
  sumarDinero,
} from './dinero';

/** Normaliza espacios duros de Intl para comparar textos. */
const normalizar = (texto: string) => texto.replace(/\s/gu, ' ');

describe('Dinero', () => {
  it('convierte pesos a centavos sin pérdida', () => {
    expect(dineroDesdePesos(12_500n)).toEqual({ centavos: 1_250_000n, moneda: 'COP' });
  });

  it('suma montos de forma exacta (0,10 + 0,20 = 0,30)', () => {
    const total = sumarDinero(dineroDesdeCentavos(10n), dineroDesdeCentavos(20n));
    expect(sonIgualesDinero(total, dineroDesdeCentavos(30n))).toBe(true);
  });

  it('resta y multiplica de forma exacta', () => {
    expect(restarDinero(dineroDesdePesos(100n), dineroDesdeCentavos(1n)).centavos).toBe(9_999n);
    expect(multiplicarDinero(dineroDesdePesos(150_000n), 3n)).toEqual(dineroDesdePesos(450_000n));
  });

  it('maneja montos que superan la precisión de number', () => {
    const enorme = dineroDesdeCentavos(9_007_199_254_740_993n);
    expect(sumarDinero(enorme, dineroDesdeCentavos(1n)).centavos).toBe(9_007_199_254_740_994n);
  });

  it.each([
    ['12500', 1_250_000n],
    ['12500.5', 1_250_050n],
    ['12500,05', 1_250_005n],
    [' -80.25 ', -8_025n],
  ])('interpreta el texto "%s"', (texto, centavos) => {
    expect(dineroDesdeTexto(texto)).toEqual({ ok: true, valor: dineroDesdeCentavos(centavos) });
  });

  it.each(['', 'abc', '1.234', '12.5.0', '1e5'])('rechaza el texto inválido "%s"', (texto) => {
    const resultado = dineroDesdeTexto(texto);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.error.codigo).toBe('monto-invalido');
  });

  it('formatea pesos enteros sin decimales', () => {
    expect(normalizar(formatearDinero(dineroDesdePesos(1_250_000n)))).toBe('$ 1.250.000');
  });

  it('formatea centavos y montos negativos', () => {
    expect(normalizar(formatearDinero(dineroDesdeCentavos(1_250_050n)))).toBe('$ 12.500,50');
    expect(normalizar(formatearDinero(dineroDesdeCentavos(-8_025n)))).toBe('-$ 80,25');
  });
});
