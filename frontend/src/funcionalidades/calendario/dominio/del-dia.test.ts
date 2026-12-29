import { describe, expect, it } from 'vitest';

import { apartada, estadia, f, habitacion } from './apoyo-pruebas';
import type { HabitacionCalendario } from './calendario';
import { dondeEsta, dondeEstuvo } from './dejadas';
import { cumple, delDia as delDiaEn } from './del-dia';
import { situacionDe } from './situacion';

const dias = { desde: f('2026-12-22'), hasta: f('2026-12-30'), hoy: f('2026-12-22') };
const delDia = (h: HabitacionCalendario, en: typeof dias, ...otras: HabitacionCalendario[]) =>
  delDiaEn(h, en, dondeEsta({ habitaciones: [h, ...otras] }));

describe('una habitación un día', () => {
  it('dice quién sale y quién llega el mismo día', () => {
    const d = delDia(
      habitacion(
        {},
        estadia(1, '2026-12-20', '2026-12-22'),
        estadia(2, '2026-12-22', '2026-12-24'),
      ),
      dias,
    );
    expect([d.sale?.numero, d.llega?.numero, d.sigue, d.libre]).toEqual([1, 2, null, null]);
    expect(cumple(d, 'llegan') && cumple(d, 'salen') && cumple(d, 'todas')).toBe(true);
    expect(cumple(d, 'libres')).toBe(false);
  });

  it('dice cuántas noches queda libre, o que nadie más llega', () => {
    const con = delDia(habitacion({}, estadia(1, '2026-12-25', '2026-12-26')), dias);
    expect(con.libre).toMatchObject({ noches: 3, hasta: '2026-12-25', oMas: false });
    const sin = delDia(habitacion({}), dias);
    expect(sin.libre).toMatchObject({ noches: 8, oMas: true });
    expect(cumple(sin, 'libres')).toBe(true);
  });

  it('libre no siempre es que se pueda vender', () => {
    const fuera = habitacion({ estado: 'fuera-de-servicio' });
    expect(delDia(fuera, dias).libre?.porVender).toBeNull();
    expect(delDia(fuera, { ...dias, desde: f('2026-12-23') }).libre?.porVender).not.toBeNull();
    const ayer = delDia(habitacion({}), { ...dias, desde: f('2026-12-21') });
    expect(ayer.libre?.porVender).toBeNull();
    expect(cumple(ayer, 'libres')).toBe(false);
  });

  it.each([
    ['2026-12-23', '2026-12-24', 'por-llegar'],
    ['2026-12-22', '2026-12-24', 'llega-hoy'],
    ['2026-12-21', '2026-12-24', 'sin-check-in'],
    ['2026-12-21', '2026-12-22', 'sale-hoy'],
    ['2026-12-20', '2026-12-21', 'terminada'],
  ])('del %s al %s: %s', (entrada, salida, situacion) => {
    expect(
      situacionDe(
        { entrada: f(entrada), salida: f(salida), alojado: false, yaSalio: false },
        dias.hoy,
      ),
    ).toBe(situacion);
  });

  it('después del check-out ya salió, sea hoy o antes', () => {
    for (const salida of [f('2026-12-21'), f('2026-12-22')]) {
      const estadia = { entrada: f('2026-12-20'), salida, alojado: true, yaSalio: true };
      expect(situacionDe(estadia, dias.hoy)).toBe('ya-salio');
    }
  });

  it('con su check-in hecho está en curso, también el día en que entra', () => {
    for (const entrada of [f('2026-12-21'), f('2026-12-22')]) {
      expect(
        situacionDe({ entrada, salida: f('2026-12-24'), alojado: true, yaSalio: false }, dias.hoy),
      ).toBe('en-curso');
    }
  });

  it('apartada no está libre, y el hueco de antes termina donde empieza', () => {
    const h = habitacion({ apartadas: [apartada('2026-12-24', '2026-12-26')] });
    const antes = delDia(h, dias);
    expect([antes.apartada, antes.libre?.noches]).toEqual([null, 2]);
    const esaNoche = delDia(h, { ...dias, desde: f('2026-12-25') });
    expect(esaNoche.apartada?.bloqueoId).toBe('b2026-12-24');
    expect([esaNoche.libre, esaNoche.llega]).toEqual([null, null]);
  });
});

describe('quien pasó de una habitación a otra (#103)', () => {
  const luz = {
    ...estadia(1, '2026-12-20', '2026-12-25'),
    ...{ alojado: true, habitacionDesde: f('2026-12-22') },
  };
  const nueva = habitacion({ habitacionId: 'h204', numero: '204' }, luz);
  const dejada = { reservaId: 'r1', desde: f('2026-12-20'), hasta: f('2026-12-22') };
  const antes = habitacion({ habitacionId: 'h203', numero: '203', dejadas: [dejada] });
  const ayer = { ...dias, desde: f('2026-12-21') };

  it('la noche anterior durmió en la que dejó, y la nueva estaba libre', () => {
    const vieja = delDia(antes, ayer, nueva);
    expect(vieja.dejada?.ahora?.habitacion.numero).toBe('204');
    expect([vieja.libre, vieja.sigue]).toEqual([null, null]);
    const otra = delDia(nueva, ayer);
    expect([otra.sigue, otra.llega]).toEqual([null, null]);
    expect(otra.libre?.noches).toBe(1);
  });

  it('desde que pasó sigue en la nueva, no llega, y la que dejó queda libre', () => {
    const hoy = delDia(nueva, dias);
    expect([hoy.sigue?.numero, hoy.llega]).toEqual([1, null]);
    expect(delDia(antes, dias, nueva)).toMatchObject({ dejada: null, libre: { oMas: true } });
  });

  it('si no se ve dónde está, lo dice sin nombrarlo', () => {
    expect(delDia(antes, ayer).dejada).toEqual({ ahora: null });
  });

  it('dice dónde estuvo antes, en orden', () => {
    const primera = habitacion({
      numero: '101',
      dejadas: [{ reservaId: 'r1', desde: f('2026-12-19'), hasta: f('2026-12-20') }],
    });
    expect(dondeEstuvo({ habitaciones: [antes, primera, nueva] }, 'r1')).toEqual([
      { numero: '101', hasta: '2026-12-20' },
      { numero: '203', hasta: '2026-12-22' },
    ]);
  });
});
