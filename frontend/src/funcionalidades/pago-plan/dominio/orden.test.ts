import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { type Orden, siguienteConsulta, situacionDe } from './orden';

const orden = (
  estado: Orden['estado'],
  pago: NonNullable<Orden['pago']>['estado'] | null,
  vigencia: Orden['vigencia'] = null,
): Orden => ({
  ordenId: 'o',
  planId: 'p',
  planNombre: 'Esencial',
  sedes: [],
  subtotal: Dinero.cero(),
  iva: Dinero.cero(),
  total: Dinero.cero(),
  estado,
  modo: pago && 'real',
  vigencia,
  motivoRechazo: null,
  pago: pago && { referencia: 'r', estado: pago },
});

describe('qué se muestra de una orden', () => {
  it.each([
    ['pendiente', null, undefined, 'por-pagar'],
    ['pendiente', 'creado', undefined, 'por-pagar'],
    ['pendiente', 'creado', 'tx', 'confirmando'],
    ['pendiente', 'pendiente', undefined, 'confirmando'],
    ['pendiente', 'rechazado', 'tx', 'rechazado'],
    ['pagada', 'aprobado', 'tx', 'pagada'],
    ['anulada', 'anulado', undefined, 'devuelta'],
    // Una transacción en la dirección de una orden que nunca se empezó a pagar no significa nada.
    ['pendiente', null, 'tx', 'por-pagar'],
  ] as const)('%s con pago %s y transacción %s: %s', (estado, pago, transaccion, esperada) => {
    expect(situacionDe(orden(estado, pago), transaccion)).toBe(esperada);
  });

  it('solo está activa si el pago dio días de uso', () => {
    const vigencia = { desde: '2026-12-23', ultimoDia: '2027-01-22' };
    expect(situacionDe(orden('pagada', 'aprobado', vigencia), 'tx')).toBe('activa');
    expect(situacionDe(orden('anulada', 'anulado', vigencia), 'tx')).toBe('devuelta');
  });

  it('pregunta seguido al principio, luego menos y al final para', () => {
    expect([0, 59_000, 61_000, 599_000, 600_000].map(siguienteConsulta)).toEqual([
      3000,
      3000,
      10_000,
      10_000,
      false,
    ]);
  });
});
