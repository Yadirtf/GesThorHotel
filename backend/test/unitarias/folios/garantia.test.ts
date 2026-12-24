import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { ConsultarSinGarantia } from '../../../src/modulos/folios/aplicacion/consultar-sin-garantia';
import { type PorLlegar, sinGarantia } from '../../../src/modulos/folios/dominio/garantia';
import { quien } from '../reservas/reservas-en-memoria';

/** A quién le falta el anticipo (#94). */
const reserva = (numero: number, resto: Partial<PorLlegar> = {}): PorLlegar => ({
  ...{ reservaId: `r${numero}`, numero, entrada: '2027-01-10' as Fecha },
  ...{ grupoId: null, companiaId: null, porLlegar: true },
  ...resto,
});
const faltan = (
  reservas: readonly PorLlegar[],
  conPago: string[] = [],
  conCredito: string[] = [],
) => sinGarantia(reservas, new Set(conPago), new Set(conCredito)).map(({ numero }) => numero);

describe('sin garantía', () => {
  it('primero la que llega antes; a igual fecha, la que se vendió antes', () => {
    const manana = { entrada: '2027-01-05' as Fecha };
    expect(faltan([reserva(3), reserva(2), reserva(9, manana)])).toEqual([9, 2, 3]);
  });

  it('un pago en la cuenta la quita', () => {
    expect(faltan([reserva(1), reserva(2)], ['r1'])).toEqual([2]);
  });

  it('un pago en una del grupo las cubre a todas, aunque esa ya haya entrado', () => {
    const grupo = { grupoId: 'g1' };
    const entro = reserva(1, { ...grupo, porLlegar: false });
    const reservas = [entro, reserva(2, grupo), reserva(3, grupo), reserva(4, { grupoId: 'g2' })];
    expect(faltan(reservas)).toEqual([2, 3, 4]);
    expect(faltan(reservas, ['r1'])).toEqual([4]);
  });

  it('a la empresa que el hotel le fía no se le pide; a la que paga al salir, sí', () => {
    const reservas = [reserva(1, { companiaId: 'fia' }), reserva(2, { companiaId: 'contado' })];
    expect(faltan(reservas, [], ['fia'])).toEqual([2]);
  });
});

describe('la lista para pedir anticipos', () => {
  const consultar = (cuantas: number) =>
    new ConsultarSinGarantia(
      {
        leer: () =>
          Promise.resolve({
            reservas: Array.from({ length: cuantas }, (_, i) => reserva(i + 1)),
            conPago: new Set<string>(),
          }),
      },
      { leer: () => Promise.resolve(new Set<string>()) },
      { leer: (_, ids) => Promise.resolve(ids.map((reservaId) => ({ reservaId }))) },
      { ahora: () => new Date('2027-01-01T17:00:00Z') },
    ).ejecutar(quien);

  it('nombra solo las primeras 200 y dice que hay más', async () => {
    expect(await consultar(200)).toMatchObject({ hayMas: false });
    const { reservas, hayMas } = await consultar(201);
    expect([reservas.length, reservas[0]?.reservaId, hayMas]).toEqual([200, 'r1', true]);
  });
});
