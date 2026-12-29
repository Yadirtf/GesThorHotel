import { describe, expect, it } from 'vitest';

import { Dinero } from '@gesthor/dominio';

import { cuadra, pasadoEn, type Traslado, type Traslados } from './traslado';

const monto = Dinero.dePesos(180_000n);
const PASADO = {
  ...{ id: 'uno', cuenta: 1, companiaId: 'viajes', razonSocial: 'Viajes' },
  ...{ monto, registradoEn: new Date(), deshecho: null },
} as Traslado;
const con = (...traslados: Traslado[]) => ({ traslados }) as unknown as Traslados;
const pedido = (companiaId: string | null) =>
  ({ movimientoId: 'uno', cuenta: 1, companiaId }) as Parameters<typeof pasadoEn>[1];

describe('si quedó a cargo de la empresa', () => {
  it('es el mismo id, la misma cuenta y la misma empresa', () => {
    expect(pasadoEn(con(PASADO), pedido('viajes'))).toBe(true);
    expect(pasadoEn(con(PASADO), pedido('otra'))).toBe(false);
    expect(pasadoEn(con({ ...PASADO, cuenta: 2 }), pedido('viajes'))).toBe(false);
  });

  it('si no se ve cuál empresa es, basta el id', () => {
    expect(pasadoEn(con(PASADO), pedido(null))).toBe(true);
    expect(pasadoEn(con({ ...PASADO, companiaId: null }), pedido('viajes'))).toBe(true);
  });
});

it('cuadra si lo que sigue pasado suma lo que dice la cuenta', () => {
  const deshecho = { ...PASADO, deshecho: { motivo: 'otro' } } as unknown as Traslado;
  expect(cuadra(con(PASADO, deshecho), monto)).toBe(true);
  expect(cuadra(con(deshecho), Dinero.cero())).toBe(true);
  expect(cuadra(con(PASADO), Dinero.cero())).toBe(false);
});
