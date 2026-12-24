import { describe, expect, it } from 'vitest';

import { detallesDe } from './detalles';
import { movimientoDe } from './ejemplos';
import { contar } from './frases';
import { hoyEnColombia } from './por-dia';

const HOY = hoyEnColombia(new Date('2026-12-22T15:00:00Z'));

describe('lo apartado para un grupo (#93)', () => {
  it.each([
    ['reservas.habitaciones-apartadas', 'apartó habitaciones para el grupo 12'],
    [
      'reservas.apartadas-prorrogadas',
      'cambió hasta cuándo se apartan las habitaciones del grupo 12',
    ],
    ['reservas.apartadas-liberadas', 'devolvió a la venta las habitaciones apartadas del grupo 12'],
  ] as const)('%s', (tipo, que) => {
    const dicho = contar(movimientoDe({ tipo, detalle: { referencia: '12' } }));
    expect(dicho.que).toBe(que);
  });

  it('dice la fecha de antes y la de ahora', () => {
    const cambios = [
      { campo: 'apartadasHasta', de: null, antes: '2027-01-03', despues: '2027-01-06' },
    ] as const;
    const movimiento = movimientoDe({ detalle: { cambios } });
    expect(detallesDe(movimiento, HOY)).toEqual([
      'Apartadas hasta: antes 3 de enero de 2027, ahora 6 de enero de 2027',
    ]);
  });
});
