import { describe, expect, it } from 'vitest';

import { finDeVisita, minutosQueQuedan, motivoDeCorte } from './visita';

const MIN = 60_000;

describe('cuánto queda de la visita (#118)', () => {
  it('cuenta 30 minutos, redondea hacia arriba y no baja de cero', () => {
    const hasta = finDeVisita(0);
    expect(minutosQueQuedan(hasta, 0)).toBe(30);
    expect(minutosQueQuedan(hasta, 1)).toBe(30);
    expect(minutosQueQuedan(hasta, 25 * MIN)).toBe(5);
    expect(minutosQueQuedan(hasta, 29.5 * MIN)).toBe(1);
    expect(minutosQueQuedan(hasta, 99 * MIN)).toBe(0);
  });
  it('un corte en el último minuto es por el tiempo', () => {
    expect(motivoDeCorte(10 * MIN, 9.5 * MIN)).toBe('tiempo');
    expect(motivoDeCorte(10 * MIN, 5 * MIN)).toBe('cerrada');
  });
});
