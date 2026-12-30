import { describe, expect, it } from 'vitest';

import { aFolio, esquemaFolio } from './leer-folio';

const CUERPO = {
  ...{ noches: [], penalidad: null, movimientos: [], saldo: '0.00', admiteConsumos: false },
  totales: { alojamiento: '0.00', consumos: '0.00', pagos: '0.00', trasladado: '0.00' },
};
const facturasDe = (...cuentas: readonly object[]) =>
  aFolio(
    esquemaFolio.parse({
      ...CUERPO,
      cuentas: cuentas.map((c, i) => ({ numero: i + 1, saldo: '0.00', ...c })),
    }),
  ).cuentas.map((c) => c.facturaAfuera);

describe('leer la factura de cada cuenta (#107)', () => {
  it('solo la pendiente de integración se hace afuera', () => {
    const pendiente = { factura: { estado: 'pendiente_integracion' } };
    expect(facturasDe(pendiente, { factura: null })).toEqual([true, false]);
  });

  it('una API anterior, o un estado que esta versión no conoce, no impiden ver la cuenta', () => {
    expect(facturasDe({}, { factura: { estado: 'emitida', numero: 'FE-1' } })).toEqual([
      false,
      false,
    ]);
    expect(aFolio(esquemaFolio.parse(CUERPO)).cuentas).toMatchObject([{ facturaAfuera: false }]);
  });
});
