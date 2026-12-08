import { expect, it } from 'vitest';
import type { Reserva } from './reserva';

it('las pruebas pueden usar vitest', () => {
  const reserva: Reserva = { id: 'r1', saldo: 0n };
  expect(reserva.id).toBe('r1');
});
