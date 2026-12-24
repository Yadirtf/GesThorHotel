import { describe, expect, it } from 'vitest';
import { escribirCursor } from '../../../src/modulos/folios/presentacion/cursor-caja';
import {
  esquemaAbrir,
  esquemaCierre,
  esquemaConsultaTurnos,
} from '../../../src/modulos/folios/presentacion/esquemas-caja';
import { uuid } from '../reservas/reservas-en-memoria';

const CEROS = { efectivo: '0.00', tarjeta: '0.00', nequi: '0.00', transferencia: '0.00' };
const dif = (cambio: object = {}) => ({
  ...{ medio: 'nequi', valor: '-1.00', motivo: 'otro-turno', ...cambio },
});

describe('lo que llega para la caja (#97)', () => {
  it.each(['0.00', '200000.00', '100000000.00'])('base %j sirve', (base) => {
    expect(esquemaAbrir.safeParse({ turnoId: uuid(1), base }).success).toBe(true);
  });
  it.each(['-1.00', '1.50', '1', '01.00', '1000000000.00', '1e3', ' 1.00', '', 5000, null])(
    'base %j no sirve',
    (base) => {
      expect(esquemaAbrir.safeParse({ turnoId: uuid(1), base }).success).toBe(false);
    },
  );

  it('contar pide los cuatro medios; solo en pesos, y en contra se puede', () => {
    const sirve = (cambio: object) =>
      esquemaCierre.safeParse({ contado: { ...CEROS, ...cambio }, diferencias: [] }).success;
    expect([sirve({}), sirve({ nequi: '-5.00' })]).toEqual([true, true]);
    const malos = [{ nequi: undefined }, { nequi: '1.5' }, { nequi: 'NaN' }, { cheque: '0.00' }];
    expect(malos.map(sirve)).toEqual([false, false, false, false]);
    expect(sirve({ nequi: '9999999999999.00' })).toBe(false);
  });

  it('cada diferencia trae su motivo de la lista, una por medio y nunca en cero', () => {
    const sirve = (diferencias: unknown) =>
      esquemaCierre.safeParse({ contado: CEROS, diferencias }).success;
    expect(sirve([dif(), dif({ medio: 'efectivo', valor: '10.00' })])).toBe(true);
    const malas = [
      ...[null, undefined, [dif(), dif()], [dif({ valor: '0.00' })]],
      ...[[dif({ motivo: 'porque sí' })], [dif({ nota: 'x' })], [dif({ medio: 'cheque' })]],
    ];
    expect(malas.map(sirve).every((s) => !s)).toBe(true);
  });

  it('el cursor vuelve igual; uno inventado no pasa', () => {
    const posicion = { abiertoEn: new Date('2026-12-22T12:02:03.004Z'), id: uuid(3) };
    const leer = (cursor: string) =>
      esquemaConsultaTurnos.safeParse({ estado: 'cerradas', cursor });
    expect(leer(escribirCursor(posicion)).data?.cursor).toEqual(posicion);
    const falso = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString('base64url');
    const malos = ['x', '', falso({ e: '0000-01-01T00:00:00.000Z', i: uuid(1) }), falso([1])];
    expect(malos.map((m) => leer(m).success)).toEqual([false, false, false, false]);
  });
});
