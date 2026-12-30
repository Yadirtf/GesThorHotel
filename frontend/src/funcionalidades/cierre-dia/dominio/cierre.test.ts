import { leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { cuantosDias, loQueSigue, quedanOtros } from './cierre';

const f = (texto: string) => {
  const leida = leerFecha(texto);
  if (!leida) throw new Error(texto);
  return leida;
};

describe('los días por cerrar', () => {
  it('cuenta los dos extremos, también de un año a otro', () => {
    expect(cuantosDias({ desde: f('2026-12-30'), hasta: f('2026-12-30') })).toBe(1);
    expect(cuantosDias({ desde: f('2026-12-30'), hasta: f('2027-01-02') })).toBe(4);
  });

  it('el que sigue se abre el día después', () => {
    expect(loQueSigue(f('2026-12-30'))).toEqual({ dia: '2026-12-31', abre: '2027-01-01' });
  });

  it('quedan otros solo si son 366 y no llegan a la última noche', () => {
    const dias = { desde: f('2025-12-29'), hasta: f('2026-12-29') };
    expect(quedanOtros(dias, f('2026-12-30'))).toBe(false);
    expect(quedanOtros(dias, f('2026-12-31'))).toBe(true);
    expect(quedanOtros({ ...dias, desde: f('2026-01-01') }, f('2026-12-31'))).toBe(false);
  });
});
