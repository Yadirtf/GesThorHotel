import { describe, expect, it } from 'vitest';

import { faseDeUso } from './inactividad';

describe('faseDeUso', () => {
  it.each([
    [0, { tipo: 'en-uso' }],
    [14 * 60_000 - 1, { tipo: 'en-uso' }],
    [14 * 60_000, { tipo: 'por-cerrar', segundos: 60 }],
    [15 * 60_000 - 1, { tipo: 'por-cerrar', segundos: 1 }],
    [15 * 60_000, { tipo: 'agotada' }],
    [24 * 3_600_000, { tipo: 'agotada' }],
    // El reloj del equipo se corrigió hacia atrás: cuenta como recién usado.
    [-3_600_000, { tipo: 'en-uso' }],
  ])('a los %i ms sin uso', (sinUso, esperado) => {
    expect(faseDeUso(1_000_000_000, 1_000_000_000 + sinUso)).toEqual(esperado);
  });
});
