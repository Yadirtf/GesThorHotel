import { describe, expect, it } from 'vitest';

import { verNit } from './vista-nit';

describe('verNit', () => {
  it('calcula el dígito de verificación mientras se escribe', () => {
    expect(verNit('800197268')).toEqual({ estado: 'valido', legible: '800.197.268-4', digito: 4 });
  });

  it('dice cuál es el dígito correcto si el escrito no corresponde', () => {
    expect(verNit('800.197.268-7')).toEqual({ estado: 'digito-incorrecto', esperado: 4 });
  });

  it('sospecha del dígito de verificación pegado sin guion', () => {
    expect(verNit('9003739134')).toMatchObject({
      estado: 'valido',
      sinUltimoDigito: '900.373.913-4',
    });
    expect(verNit('9003739135')).not.toHaveProperty('sinUltimoDigito');
  });

  it('distingue vacío de incompleto', () => {
    expect(verNit('  ')).toEqual({ estado: 'vacio' });
    expect(verNit('8001')).toEqual({ estado: 'incompleto' });
  });
});
