import { describe, expect, it } from 'vitest';

import { apartada, estadia, f, habitacion } from './apoyo-pruebas';
import type { HabitacionCalendario } from './calendario';
import type { DondeEsta } from './dejadas';
import { type Celda, celdasDe, nochesDelHueco } from './celdas';

const HOY = f('2026-12-22');
const ver = (
  h: HabitacionCalendario,
  desde = '2026-12-22',
  dias = 7,
  donde: DondeEsta = new Map(),
) => celdasDe(h, { desde: f(desde), dias, hoy: HOY, donde });
const forma = (celdas: readonly Celda[]) =>
  celdas.map((c) => [
    c.tipo === 'estadia' ? c.estadia.numero : c.tipo === 'hueco' ? c.hueco.entrada : '-',
    c.inicio,
    c.medios,
  ]);

describe('celdas de una habitación', () => {
  it('va de la mitad del día en que llega a la mitad del que sale, sin espacios perdidos', () => {
    const celdas = ver(
      habitacion(
        {},
        estadia(1, '2026-12-23', '2026-12-25'),
        estadia(2, '2026-12-25', '2026-12-26'),
      ),
    );
    expect(forma(celdas)).toEqual([
      ['2026-12-22', 0, 3],
      [1, 3, 4],
      [2, 7, 2],
      ['2026-12-26', 9, 5],
    ]);
    expect(celdas.reduce((n, c) => n + c.medios, 0)).toBe(14);
  });

  it('la que viene de antes o sigue después se recorta y lo dice', () => {
    const [antes, , despues] = ver(
      habitacion(
        {},
        estadia(1, '2026-12-20', '2026-12-23'),
        estadia(2, '2026-12-27', '2027-01-03'),
      ),
    );
    expect(antes).toMatchObject({ inicio: 0, medios: 3, vieneDeAntes: true, sigueDespues: false });
    expect(despues).toMatchObject({
      inicio: 11,
      medios: 3,
      vieneDeAntes: false,
      sigueDespues: true,
    });
  });

  it('quien sale el primer día ocupa solo esa mañana, y esa noche se puede vender', () => {
    expect(forma(ver(habitacion({}, estadia(1, '2026-12-20', '2026-12-22'))))).toEqual([
      [1, 0, 1],
      ['2026-12-22', 1, 13],
    ]);
  });

  it('quien cambió de habitación ocupa la nueva solo desde ese día', () => {
    const cambiada = {
      ...estadia(1, '2026-12-20', '2026-12-25'),
      habitacionDesde: f('2026-12-23'),
    };
    const antes = estadia(2, '2026-12-20', '2026-12-23');
    expect(forma(ver(habitacion({}, antes, cambiada)))).toEqual([
      [2, 0, 3],
      [1, 3, 4],
      ['2026-12-25', 7, 7],
    ]);
  });

  it('la mañana antes de quien llega el primer día no es una noche libre', () => {
    expect(forma(ver(habitacion({}, estadia(1, '2026-12-22', '2026-12-29'))))).toEqual([
      ['-', 0, 1],
      [1, 1, 13],
    ]);
  });

  it('no ofrece noches que ya pasaron, ni la de hoy si está fuera de servicio', () => {
    const pasado = habitacion({}, estadia(1, '2026-12-22', '2026-12-23'));
    expect(forma(ver(pasado, '2026-12-20', 4))).toEqual([
      ['-', 0, 5],
      [1, 5, 2],
      ['2026-12-23', 7, 1],
    ]);
    expect(forma(ver(habitacion({}), '2026-12-20', 4))).toEqual([
      ['-', 0, 4],
      ['2026-12-22', 4, 4],
    ]);
    expect(forma(ver(habitacion({ estado: 'fuera-de-servicio' })))).toEqual([
      ['-', 0, 2],
      ['2026-12-23', 2, 12],
    ]);
    expect(forma(ver(habitacion({ estado: null })))).toEqual([['-', 0, 14]]);
  });

  it('distingue lo que no se vende de lo que ya pasó', () => {
    const cerradas = (h: HabitacionCalendario) =>
      ver(h, '2026-12-21').map((c) => [c.inicio, c.medios, c.tipo === 'nada' && c.cerrada]);
    expect(cerradas(habitacion({ estado: 'fuera-de-servicio' }))).toEqual([
      [0, 2, false],
      [2, 2, true],
      [4, 10, false],
    ]);
    expect(cerradas(habitacion({ estado: null }))).toEqual([
      [0, 2, false],
      [2, 12, true],
    ]);
  });

  it('en un hueco ancho cada noche tiene su parte, y juntas lo llenan', () => {
    const partes = (entrada: string, salida: string) =>
      ver(habitacion({}, estadia(1, entrada, salida))).flatMap((c) =>
        c.tipo === 'hueco'
          ? [nochesDelHueco(c, c.hueco).map((n) => `${n.noche.slice(8)}:${n.medios}`)]
          : [],
      );
    expect(partes('2026-12-24', '2026-12-27')).toEqual([
      ['22:2', '23:3'],
      ['27:1', '28:2'],
    ]);
    expect(partes('2026-12-23', '2026-12-27')[0]).toEqual(['22:3']);
  });

  it('lo apartado ocupa sus noches entre las reservas, en orden', () => {
    const celdas = ver(
      habitacion(
        { apartadas: [apartada('2026-12-23', '2026-12-25')] },
        estadia(1, '2026-12-25', '2026-12-27'),
      ),
    );
    expect(celdas.map((c) => [c.tipo, c.inicio, c.medios])).toEqual([
      ['hueco', 0, 3],
      ['apartada', 3, 4],
      ['estadia', 7, 4],
      ['hueco', 11, 3],
    ]);
  });

  it('quien pasó a otra ocupa la nueva desde ese día, y en la que dejó queda dónde está', () => {
    const luz = { ...estadia(1, '2026-12-20', '2026-12-25'), habitacionDesde: f('2026-12-22') };
    const nueva = habitacion({ numero: '204' }, luz);
    expect(forma(ver(nueva, '2026-12-20')).slice(0, 2)).toEqual([
      ['-', 0, 5],
      [1, 5, 6],
    ]);
    const dejada = { reservaId: 'r1', desde: f('2026-12-20'), hasta: f('2026-12-22') };
    const donde = new Map([['r1', { estadia: luz, habitacion: nueva }]]);
    const vieja = ver(habitacion({ dejadas: [dejada] }), '2026-12-20', 7, donde);
    expect(vieja[1]).toMatchObject({ tipo: 'dejada', inicio: 1, medios: 4 });
    expect(vieja[1]?.tipo === 'dejada' && vieja[1].ahora?.habitacion.numero).toBe('204');
    const sinVerla = ver(habitacion({ dejadas: [dejada] }), '2026-12-20');
    expect(sinVerla[1]).toMatchObject({ tipo: 'dejada', ahora: null });
  });
});
