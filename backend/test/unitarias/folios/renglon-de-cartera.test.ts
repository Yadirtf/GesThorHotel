import { describe, expect, it } from 'vitest';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import {
  deudaDe,
  deudaVisible,
  posicionEnSede,
} from '../../../src/modulos/folios/infraestructura/deuda-pg';
import {
  aRenglon,
  type FilaRenglon,
} from '../../../src/modulos/folios/infraestructura/renglon-de-cartera';

const fila: FilaRenglon = {
  ...{ id: 'r1', sedeId: 's1', monto: '40000.00', registradoEn: '2026-12-24T13:00:00.000Z' },
  ...{ registradoPor: 'p1', deshechoEn: null, deshechoPor: '', motivo: '' },
  ...{ reservaId: null, cuenta: null, medio: null, retencion: null, enSuCaja: false },
};

describe('aRenglon', () => {
  it('distingue la cuenta pasada, el pago y la retención', () => {
    expect(aRenglon({ ...fila, reservaId: 'v1', cuenta: 2 })).toMatchObject({
      ...{ clase: 'cuenta', reservaId: 'v1', cuenta: 2, deshecho: null },
    });
    expect(aRenglon({ ...fila, medio: 'transferencia', enSuCaja: true })).toMatchObject({
      ...{ clase: 'pago', medio: 'transferencia', enSuCaja: true },
    });
    expect(aRenglon({ ...fila, retencion: 'renta' as FilaRenglon['retencion'] })).toMatchObject({
      ...{ clase: 'retencion', retencion: 'renta' },
    });
  });

  it('lo deshecho dice quién, cuándo y por qué', () => {
    const deshecho = {
      ...{ deshechoEn: '2026-12-25T13:00:00.000Z', deshechoPor: 'p2' },
      motivo: 'empresa-equivocada',
    };
    expect(aRenglon({ ...fila, reservaId: 'v1', cuenta: 1, ...deshecho }).deshecho).toEqual({
      ...{ en: new Date(deshecho.deshechoEn), por: 'p2', motivo: 'empresa-equivocada' },
    });
  });

  it('uno que no es nada de eso es un error, no un renglón en blanco', () => {
    expect(() => aRenglon(fila)).toThrow('no es ni cuenta, ni pago, ni retención');
  });
});

describe('la deuda de una empresa', () => {
  const con = (...rows: readonly object[]) =>
    ({ execute: () => Promise.resolve({ rows }) }) as unknown as Transaccion;

  it('lee cada valor en su lugar', async () => {
    expect((await deudaDe(con({ deuda: '70000.00' }), 'c1')).aTexto()).toBe('70000.00');
    const visible = await deudaVisible(con({ saldo: '70000.00', enSede: '40000.00' }), 'c1');
    expect([visible.saldo.aTexto(), visible.enSede.aTexto()]).toEqual(['70000.00', '40000.00']);
    const { debe, pasado, retenido } = await posicionEnSede(
      con({ debe: '10000.00', pasado: '40000.00', retenido: '3000.00' }),
      'c1',
    );
    expect([debe, pasado, retenido].map((d) => d.aTexto())).toEqual([
      ...['10000.00', '40000.00', '3000.00'],
    ]);
  });

  it('si la base no responde un valor, falla: nunca dice que no debe nada', async () => {
    await expect(deudaDe(con(), 'c1')).rejects.toThrow('monto ilegible');
    await expect(deudaVisible(con(), 'c1')).rejects.toThrow('monto ilegible');
    await expect(posicionEnSede(con(), 'c1')).rejects.toThrow('monto ilegible');
  });
});
