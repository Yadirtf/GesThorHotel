import { describe, expect, it } from 'vitest';

import { estadia, f, habitacion } from './apoyo-pruebas';
import { cuadriculaDe, mover, primera } from './cuadricula';

const calendario = {
  hoy: f('2026-12-22'),
  desde: f('2026-12-22'),
  hasta: f('2026-12-29'),
  pisos: [
    { pisoId: 'p1', nombre: 'Piso 1' },
    { pisoId: 'p2', nombre: 'Piso 2' },
  ],
  tipos: [{ tipoId: 't1', nombre: 'Doble', capacidad: 2 }],
  habitaciones: [
    habitacion({ habitacionId: 'a', estado: null, pisoId: 'p1' }),
    habitacion({ habitacionId: 'b', pisoId: 'p1' }, estadia(1, '2026-12-24', '2026-12-26')),
    habitacion({ habitacionId: 'c' }, estadia(2, '2026-12-22', '2026-12-27')),
  ],
};
const filas = cuadriculaDe(calendario, 'piso').flatMap((g) => g.filas);

describe('cuadrícula', () => {
  it('agrupa por piso o por tipo, sin grupos vacíos y sin perder ninguna', () => {
    const nombres = (por: 'piso' | 'tipo') => cuadriculaDe(calendario, por).map((g) => g.nombre);
    expect(nombres('piso')).toEqual(['Piso 1', 'Sin piso']);
    expect(nombres('tipo')).toEqual(['Doble']);
    expect(filas.map((x) => x.indice)).toEqual([0, 1, 2]);
  });

  it('con las flechas se va a lo que se puede tocar, saltando lo demás', () => {
    // La primera fila no tiene nada que tocar.
    expect(primera(filas)).toEqual({ fila: 1, celda: 0 });
    const en = (fila: number, celda: number) => (tecla: string) =>
      mover(filas, { fila, celda }, tecla);
    expect(en(1, 0)('ArrowRight')).toEqual({ fila: 1, celda: 1 });
    expect(en(1, 0)('ArrowLeft')).toBeNull();
    expect(en(1, 0)('ArrowUp')).toBeNull();
    // Debajo está la mañana de quien llega hoy: va a la reserva, que es lo más cercano.
    expect(en(1, 0)('ArrowDown')).toEqual({ fila: 2, celda: 1 });
    expect(en(2, 2)('ArrowUp')).toEqual({ fila: 1, celda: 2 });
    expect(en(1, 0)('End')).toEqual({ fila: 1, celda: 2 });
    expect(en(2, 2)('Home')).toEqual({ fila: 2, celda: 1 });
    expect(en(1, 0)('a')).toBeNull();
    expect(en(9, 0)('ArrowDown')).toBeNull();
  });
});
