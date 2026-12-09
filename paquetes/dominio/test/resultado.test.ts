import { describe, expect, it } from 'vitest';
import { errorDominio, exito, fallo, mapearResultado, type Resultado } from '../src/index.js';

describe('Resultado', () => {
  it('transforma el valor de un éxito', () => {
    expect(mapearResultado(exito(2n), (valor) => valor * 3n)).toEqual({ ok: true, valor: 6n });
  });

  it('deja pasar el error sin tocarlo', () => {
    const error = errorDominio('prueba.fallo', 'falló');
    const resultado = fallo(error) as Resultado<bigint, typeof error>;
    expect(mapearResultado(resultado, (valor) => valor + 1n)).toBe(resultado);
    expect(error).toEqual({ codigo: 'prueba.fallo', mensaje: 'falló' });
  });
});
