import { Dinero, type Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { decidirNoLlegaron } from '../../../src/modulos/reservas/aplicacion/decidir-no-llegaron';
import type { ReservaConCondiciones } from '../../../src/modulos/reservas/aplicacion/puertos/reservas';
import type { Reserva } from '../../../src/modulos/reservas/dominio/reserva';

/** Marcar varias a la vez en el cierre del día (#109): todas o ninguna. */
const f = (texto: string) => texto as Fecha;
const total = Dinero.deTexto('300000.00');
const leida = (reservaId: string, cambios: Partial<Reserva> = {}): ReservaConCondiciones => ({
  reserva: {
    ...{ reservaId, numero: 1001, entrada: f('2027-01-10'), salida: f('2027-01-12') },
    ...{ total: total.ok ? total.valor : Dinero.cero(), huespedId: null },
    ...{ cancelacion: null, llegada: null, ...cambios },
  } as unknown as Reserva,
  politica: 1,
  condiciones: { horaEntrada: '15:00', diasCancelacionGratis: 1, noReembolsableDesde: null },
});
const marca = (reservaId: string, penalidadVista = '60000.00') => ({
  ...{ reservaId, penalidadVista, conSenales: true },
});
const AHORA = new Date('2027-01-11T06:00:00-05:00');
const decidir = (
  leidas: ReservaConCondiciones[],
  marcas: ReturnType<typeof marca>[],
  ahora = AHORA,
) => decidirNoLlegaron(leidas, marcas, f('2027-01-10'), ahora);
const cancelada = (motivo: 'hotel' | 'no-show') => ({
  cancelacion: { motivo, penalidad: Dinero.cero() },
});

describe('decidir quiénes no llegaron', () => {
  it('cada una con su cobro y su hecho; la que ya estaba marcada se salta', () => {
    const decididas = decidir(
      [leida('a'), leida('b', cancelada('no-show'))],
      [marca('b'), marca('a')],
    );
    expect(decididas).toHaveLength(1);
    expect(decididas?.[0]).toMatchObject({ reservaId: 'a', motivo: 'no-show' });
    expect(decididas?.[0]?.penalidad.aTexto()).toBe('60000.00');
    expect(decididas?.[0]?.evento).toMatchObject({
      ...{ tipo: 'reservas.no-show-marcado', ocurridoEn: AHORA },
      carga: {
        reservaId: 'a',
        numero: 1001,
        politica: 1,
        penalidadPerdonada: null,
        conSenales: true,
      },
    });
  });

  it.each([
    ['no es de la sede', leida('otra')],
    ['ya llegó', leida('b', { llegada: {} as unknown as Reserva['llegada'] })],
    ['se canceló por otra cosa', leida('b', cancelada('hotel'))],
    ['entraba después de ese día', leida('b', { entrada: f('2027-01-11') })],
  ])('ninguna si una %s', (_, otra) => {
    expect(decidir([leida('a'), otra], [marca('a'), marca('b')])).toBeNull();
  });

  it('ninguna si una cuesta otra cosa o ya venció', () => {
    expect(decidir([leida('a')], [marca('a', '0.00')])).toBeNull();
    expect(decidir([leida('a')], [marca('a')], new Date('2027-01-17T23:00:00-05:00'))).toHaveLength(
      1,
    );
    expect(decidir([leida('a')], [marca('a')], new Date('2027-01-18T00:00:00-05:00'))).toBeNull();
  });
});
