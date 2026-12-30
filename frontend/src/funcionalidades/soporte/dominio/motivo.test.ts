import { describe, expect, it } from 'vitest';

import { validarMotivo } from './motivo';

describe('motivo de la visita de soporte (#118)', () => {
  it('sirve con lo que alguien escribiría', () => {
    expect(validarMotivo('  La caja del martes no cuadra  ')).toBeUndefined();
    expect(validarMotivo('ñ'.repeat(200))).toBeUndefined();
  });
  it.each([
    ['', /^Cuenta un poco más/],
    ['caja 1!!!!!!!!!!', /^Cuenta un poco más/],
    ['a'.repeat(203), /te sobran 3$/],
    ['La caja del\u202e martes no cuadra', /^Quita los caracteres raros/],
    ['La caja del martes\nno cuadra', /^Quita los caracteres raros/],
    ['\u3164'.repeat(12), /^Quita los caracteres raros/],
  ])('no sirve %j', (texto, error) => {
    expect(validarMotivo(texto)).toMatch(error);
  });
});
