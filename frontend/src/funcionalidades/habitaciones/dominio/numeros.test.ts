import { describe, expect, it } from 'vitest';

import { expandirRango, leerNumero, siguientePiso, sugerirDesde } from './numeros';

const rango = (desde: string, hasta = '') => {
  const r = expandirRango(desde, hasta);
  return r.ok ? r.valor : r.error;
};

describe('rango de habitaciones', () => {
  it('expande números, prefijos y ceros a la izquierda', () => {
    expect(rango('101', '104')).toEqual(['101', '102', '103', '104']);
    expect(rango(' a1 ', 'A3')).toEqual(['A1', 'A2', 'A3']);
    expect(rango('001', '003')).toEqual(['001', '002', '003']);
    expect(rango('98', '101')).toEqual(['98', '99', '100', '101']);
    expect(rango('cabaña 9', 'Cabaña 10')).toEqual(['CABAÑA 9', 'CABAÑA 10']);
  });

  it('sin «hasta» es una sola, que puede no terminar en cifra', () => {
    expect(rango('Suite')).toEqual(['SUITE']);
  });

  it('50 caben, 51 no', () => {
    expect(rango('1', '50')).toHaveLength(50);
    expect(rango('1', '51')).toHaveProperty('hasta');
  });

  it.each([
    ['', '', 'desde'],
    ['1/2', '', 'desde'],
    ['101', '1.5', 'hasta'],
    ['A1', 'B8', 'hasta'],
    ['Suite', 'Suite 3', 'hasta'],
    ['110', '101', 'hasta'],
    ['001', '10', 'hasta'],
    ['1', '99999999999999999999', 'hasta'],
  ])('%j a %j marca %s', (desde, hasta, campo) => {
    expect(Object.keys(rango(desde, hasta))).toEqual([campo]);
  });

  it('el número se guarda en mayúsculas y sin espacios de más', () => {
    expect(leerNumero(' a-12  b ')).toBe('A-12 B');
    expect(leerNumero('1'.repeat(21))).toBeNull();
  });
});

describe('sugerencias', () => {
  it('sigue al último del piso o arranca con el número del piso', () => {
    expect(sugerirDesde('Piso 1', ['102', '110', '109'], new Set(['110']))).toBe('111');
    expect(sugerirDesde('Piso 3', [], new Set())).toBe('301');
    expect(sugerirDesde('Mirador', [], new Set())).toBe('');
    expect(sugerirDesde('Piso 1', ['SUITE'], new Set())).toBe('');
  });

  it('no sugiere un número que ya existe', () => {
    expect(sugerirDesde('Piso 3', [], new Set(['301']))).toBe('');
  });

  it('propone el mismo rango un piso más arriba, o nada si no es claro', () => {
    expect(siguientePiso({ nombrePiso: 'Piso 1', desde: '101', hasta: '110' })).toEqual({
      nombrePiso: 'Piso 2',
      desde: '201',
      hasta: '210',
    });
    expect(siguientePiso({ nombrePiso: 'Piso 9', desde: '901', hasta: '' })).toEqual({
      nombrePiso: 'Piso 10',
      desde: '1001',
      hasta: '',
    });
    expect(siguientePiso({ nombrePiso: 'Mirador', desde: '1', hasta: '' })).toBeNull();
    expect(siguientePiso({ nombrePiso: 'Piso 1', desde: 'A1', hasta: 'A5' })).toBeNull();
  });
});
