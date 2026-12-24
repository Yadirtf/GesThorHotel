import { describe, expect, it } from 'vitest';

import { leerFecha } from '@gesthor/dominio';

import type { Apartadas } from './apartadas';
import { todasLasApartadas } from './confirmar-apartadas';

const fecha = (texto: string) => {
  const leida = leerFecha(texto);
  if (!leida) throw new Error(texto);
  return leida;
};
const lote = (...cuantas: number[]): Apartadas => ({
  bloqueoId: 'b',
  entrada: fecha('2027-01-10'),
  salida: fecha('2027-01-12'),
  hasta: fecha('2027-01-03'),
  habitaciones: cuantas.map((n, i) => ({ tipoId: `t${i}`, tipo: `Tipo ${i}`, cuantas: n })),
});

describe('Confirmar lo apartado', () => {
  it('empieza con todas', () => {
    expect(todasLasApartadas(lote(3, 1))).toEqual({
      t0: { cuantas: 3, personas: 2 },
      t1: { cuantas: 1, personas: 2 },
    });
  });

  it('sin pasar de las que caben en un envío', () => {
    expect(todasLasApartadas(lote(15, 10, 5))).toEqual({
      t0: { cuantas: 15, personas: 2 },
      t1: { cuantas: 5, personas: 2 },
    });
  });
});
