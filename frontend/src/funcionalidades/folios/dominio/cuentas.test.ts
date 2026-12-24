import { describe, expect, it } from 'vitest';

import { escribirParte, recortar } from './cuentas';

describe('escribir el porcentaje de una cuenta (#96)', () => {
  it('lo escrito manda y las otras bajan solo si no caben', () => {
    expect(escribirParte(['50'], 0, '70')).toEqual(['70']);
    expect(escribirParte(['34', '33'], 0, '70')).toEqual(['70', '30']);
    expect(escribirParte(['34', '33'], 0, '40')).toEqual(['40', '33']);
    expect(escribirParte(['34', '33'], 1, '900')).toEqual(['0', '100']);
  });

  it('vacío mientras se borra, y solo cifras', () => {
    expect(escribirParte(['50', '20'], 0, '')).toEqual(['', '20']);
    expect(escribirParte(['', '20'], 0, '-07 %')).toEqual(['7', '20']);
  });
});

describe('quitar cuentas', () => {
  it('lo que iba por partes iguales sigue igual; lo de la que sobra vuelve a la 1', () => {
    expect(recortar([34, 33, 33], 3, 2)).toEqual([50, 50]);
    expect(recortar([50, 50], 2, 4)).toEqual([25, 25, 25, 25]);
    expect(recortar([0, 0, 100], 3, 2)).toEqual([100]);
    expect(recortar([0, 100, 0], 3, 2)).toEqual([0, 100]);
  });
});
