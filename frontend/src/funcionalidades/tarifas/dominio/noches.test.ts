import { type Fecha, leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { proximasNoches, unAnoDespues } from './noches';

const f = (texto: string): Fecha => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  return fecha;
};

describe('repetir noches', () => {
  it('el 29 de febrero pasa al 28 si el año no lo tiene', () => {
    expect(unAnoDespues(f('2028-02-29'))).toBe('2029-02-28');
    expect(unAnoDespues(f('2027-12-31'))).toBe('2028-12-31');
  });

  it('busca el próximo año en que no hayan pasado, aunque crucen el cambio de año', () => {
    const noches = { desde: f('2023-12-15'), hasta: f('2024-01-15') };
    expect(proximasNoches(noches, f('2026-12-22'))).toEqual({
      desde: '2026-12-15',
      hasta: '2027-01-15',
    });
  });
});
