import { describe, expect, it } from 'vitest';

import { exito, fallo, mapearResultado } from './resultado';

describe('Resultado', () => {
  it('construye un éxito con su valor', () => {
    expect(exito(3)).toEqual({ ok: true, valor: 3 });
  });

  it('construye un fallo con su error', () => {
    expect(fallo('malo')).toEqual({ ok: false, error: 'malo' });
  });

  it('mapea solo el valor de un éxito', () => {
    expect(mapearResultado(exito(2), (n) => n * 10)).toEqual(exito(20));
  });

  it('deja pasar el error sin transformarlo', () => {
    const error = fallo('malo');
    expect(mapearResultado(error, (n: number) => n * 10)).toBe(error);
  });
});
