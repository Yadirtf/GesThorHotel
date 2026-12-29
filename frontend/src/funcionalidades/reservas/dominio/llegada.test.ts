import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { pasoDeCheckIn, quienDeshace, tocaSalir } from './llegada';
import type { Reserva } from './reserva';

const f = (texto: string) => texto as Fecha;
const llegada = { llegadaId: 'l1', registradaEn: '2026-12-20T20:00:00Z' };
const cierre = { salidaId: 's1', registradaEn: '2026-12-22T16:00:00Z' };
/** Del 20 al 22. */
const reserva = (cambio: Partial<Reserva> = {}): Reserva =>
  ({
    ...{ entrada: f('2026-12-20'), salida: f('2026-12-22') },
    ...{ llegada: null, cierre: null, cancelacion: null, ...cambio },
  }) as Reserva;

describe('qué se ofrece del check-in', () => {
  it.each([
    ['2026-12-19', {}, null],
    ['2026-12-20', {}, 'hacer'],
    ['2026-12-22', {}, 'hacer'],
    ['2026-12-23', {}, 'olvidada'],
    ['2026-12-29', {}, 'olvidada'],
    ['2026-12-30', {}, null],
    ['2026-12-22', { llegada }, 'ver'],
    ['2026-12-22', { llegada, cierre }, 'hoja'],
    ['2026-12-23', { llegada }, 'hoja'],
  ])('%s, %o: %s', (hoy, cambio, paso) => {
    expect(pasoDeCheckIn(reserva(cambio), f(hoy))).toBe(paso);
  });
});

describe('quién deshace un check-in', () => {
  const alas = (texto: string) => Date.parse(texto);
  it('recepción, una hora; quien supervisa, hasta el día de salida', () => {
    expect(quienDeshace(reserva(), llegada, alas('2026-12-20T20:59:00Z'), false)).toBe(
      'quien-mira',
    );
    expect(quienDeshace(reserva(), llegada, alas('2026-12-20T21:00:00Z'), false)).toBe(
      'quien-supervisa',
    );
    // Las once y media de la noche de la salida, en el hotel.
    expect(quienDeshace(reserva(), llegada, alas('2026-12-23T04:30:00Z'), true)).toBe('quien-mira');
    expect(quienDeshace(reserva(), llegada, alas('2026-12-23T05:30:00Z'), true)).toBe('nadie');
  });

  it('la que se anotó después de la salida, hasta el día siguiente', () => {
    const tarde = { ...llegada, registradaEn: '2026-12-25T15:00:00Z' };
    expect(quienDeshace(reserva(), tarde, alas('2026-12-26T15:00:00Z'), true)).toBe('quien-mira');
    expect(quienDeshace(reserva(), tarde, alas('2026-12-27T15:00:00Z'), true)).toBe('nadie');
  });

  it('con el check-out hecho, nadie', () => {
    const ahora = alas('2026-12-20T20:01:00Z');
    expect(quienDeshace(reserva({ cierre }), llegada, ahora, true)).toBe('nadie');
  });
});

it('toca salir desde el día de salida, si se alojó y no ha salido', () => {
  expect(tocaSalir(reserva({ llegada }), f('2026-12-21'))).toBe(false);
  expect(tocaSalir(reserva({ llegada }), f('2026-12-22'))).toBe(true);
  expect(tocaSalir(reserva({ llegada }), f('2026-12-25'))).toBe(true);
  expect(tocaSalir(reserva({ llegada, cierre }), f('2026-12-25'))).toBe(false);
  expect(tocaSalir(reserva(), f('2026-12-22'))).toBe(false);
});
