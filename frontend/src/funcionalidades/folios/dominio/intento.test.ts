import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import type { Folio } from './folio';
import { anotadoEn } from './intento';

const pesos = (n: bigint) => Dinero.deCentavos(n * 100n);
const folio = {
  movimientos: [
    { id: 'p', monto: pesos(1000n), medio: 'nequi', concepto: null },
    { id: 'c', monto: pesos(1000n), medio: null, concepto: '2 gaseosas' },
  ],
} as unknown as Folio;
const pago = {
  ...{ movimientoId: 'p', reservaId: 'r', cuenta: 1, medio: 'nequi' as const },
  ...{ monto: pesos(1000n), saldoVisto: pesos(1000n) },
};
const consumo = { movimientoId: 'c', reservaId: 'r', concepto: '2 gaseosas', monto: pesos(1000n) };

describe('anotadoEn', () => {
  it('quedó si están el id y lo que se mandó', () => {
    expect(anotadoEn(folio, pago)).toBe(true);
    expect(anotadoEn(folio, consumo)).toBe(true);
  });
  it('con el mismo id y otros datos no es este pedido', () => {
    expect(anotadoEn(folio, { ...pago, monto: pesos(900n) })).toBe(false);
    expect(anotadoEn(folio, { ...pago, medio: 'efectivo' })).toBe(false);
    expect(anotadoEn(folio, { ...consumo, concepto: '2 cervezas' })).toBe(false);
  });
});
