import { describe, expect, it } from 'vitest';

import { movimientoDe } from './ejemplos';
import { hoyEnColombia, porDia } from './por-dia';

const HOY = hoyEnColombia(new Date('2026-12-22T15:00:00Z'));

describe('por día', () => {
  it('agrupa por el día de Colombia, no por el de UTC', () => {
    const dias = porDia(
      [
        movimientoDe({ id: 'a', ocurridoEn: '2026-12-22T05:00:00.000Z' }),
        movimientoDe({ id: 'b', ocurridoEn: '2026-12-22T04:59:00.000Z' }),
        movimientoDe({ id: 'c', ocurridoEn: '2026-12-20T15:00:00.000Z' }),
      ],
      HOY,
    );
    expect(dias.map((d) => [d.titulo, d.filas.flat().map((m) => m.id)])).toEqual([
      ['Hoy, martes 22 de diciembre', ['a']],
      ['Ayer, lunes 21 de diciembre', ['b']],
      ['Domingo 20 de diciembre', ['c']],
    ]);
  });

  it('junta tres o más entradas y salidas seguidas, y nada más', () => {
    const tipos = [
      'sesion-abierta',
      'sesion-cerrada',
      'sesion-abierta',
      'sesion-reusada',
      'sesion-abierta',
      'sesion-cerrada',
      'codigo-recuperacion-usado',
    ] as const;
    const [dia] = porDia(
      tipos.map((t, i) => movimientoDe({ id: String(i), tipo: `identidad.${t}` })),
      HOY,
    );
    expect(dia?.filas.map((f) => f.length)).toEqual([3, 1, 1, 1, 1]);
  });
});
