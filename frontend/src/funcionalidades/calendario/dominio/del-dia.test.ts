import { describe, expect, it } from 'vitest';

import { estadia, f, habitacion } from './apoyo-pruebas';
import { cumple, delDia } from './del-dia';
import { situacionDe } from './situacion';

const dias = { desde: f('2026-12-22'), hasta: f('2026-12-30'), hoy: f('2026-12-22') };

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
    ['2026-12-21', '2026-12-24', 'en-curso'],
    ['2026-12-21', '2026-12-22', 'sale-hoy'],
    ['2026-12-20', '2026-12-21', 'terminada'],
  ])('del %s al %s: %s', (entrada, salida, situacion) => {
    expect(situacionDe({ entrada: f(entrada), salida: f(salida) }, dias.hoy)).toBe(situacion);
  });
});
