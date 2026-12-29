import { sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { apartada, estadia, f, habitacion } from './apoyo-pruebas';
import { porQueNo, porQueNoPasa, posiblesPara } from './posibles';

const luz = estadia(1, '2026-12-24', '2026-12-26');
const suya = habitacion({}, luz);
const CALENDARIO = {
  ...{ hoy: f('2026-12-23'), desde: f('2026-12-22'), hasta: f('2027-01-05'), pisos: [] },
  tipos: [
    { tipoId: 't1', nombre: 'Doble', capacidad: 2 },
    { tipoId: 't2', nombre: 'Suite', capacidad: 4 },
    { tipoId: 't3', nombre: 'Sencilla', capacidad: 1 },
  ],
  habitaciones: [
    habitacion({ habitacionId: 'suite', tipoId: 't2' }),
    suya,
    habitacion({ habitacionId: 'libre' }),
    habitacion({ habitacionId: 'seguida' }, estadia(2, '2026-12-26', '2026-12-28')),
    habitacion({ habitacionId: 'ocupada' }, estadia(3, '2026-12-25', '2026-12-28')),
    habitacion({ habitacionId: 'retirada', estado: null }),
    habitacion({ habitacionId: 'cerrada', estado: 'fuera-de-servicio' }),
    habitacion({ habitacionId: 'chica', tipoId: 't3' }),
  ],
};
const posibles = (entrada: string, salida: string, elegida = 'h101') =>
  posiblesPara(CALENDARIO, luz, suya, elegida, { entrada: f(entrada), salida: f(salida) }).map(
    (h) => h.habitacionId,
  );

describe('a dónde se puede pasar una reserva', () => {
  it('donde caben y no hay nadie, primero las del mismo tipo', () => {
    expect(posibles('2026-12-24', '2026-12-26')).toEqual([
      ...['h101', 'libre', 'seguida', 'cerrada'],
      'suite',
    ]);
  });

  it('una noche más quita la que ya tiene a otra persona, salvo si es la elegida', () => {
    expect(posibles('2026-12-24', '2026-12-27')).not.toContain('seguida');
    expect(posibles('2026-12-24', '2026-12-27', 'seguida')).toContain('seguida');
  });

  it('desde hoy no se ofrece la que está fuera de servicio', () => {
    expect(posibles('2026-12-23', '2026-12-25')).not.toContain('cerrada');
  });

  it('la que ya empezó no se pasa a otra, y lo dice así', () => {
    const alojada = estadia(1, '2026-12-22', '2026-12-26');
    const noches = { entrada: f('2026-12-22'), salida: f('2026-12-27') };
    expect(porQueNo(CALENDARIO, alojada, habitacion({ habitacionId: 'libre' }), noches)).toBe(
      'ya-empezo',
    );
    expect(porQueNo(CALENDARIO, alojada, habitacion({}, alojada), noches)).toBeNull();
  });

  it('quien cambió a donde otro durmió antes puede alargar', () => {
    const cambio = { habitacionDesde: f('2026-12-23'), alojado: true };
    const alojada = { ...estadia(1, '2026-12-22', '2026-12-24'), ...cambio };
    const suyaAhora = habitacion({}, estadia(2, '2026-12-22', '2026-12-23'), alojada);
    const noches = { entrada: f('2026-12-22'), salida: f('2026-12-25') };
    expect(porQueNo(CALENDARIO, alojada, suyaAhora, noches)).toBeNull();
  });

  it('a una apartada en esas noches no se puede pasar', () => {
    const guardada = habitacion({
      habitacionId: 'guardada',
      apartadas: [apartada('2026-12-25', '2026-12-27')],
    });
    const en = (entrada: string, salida: string) =>
      porQueNo(CALENDARIO, luz, guardada, { entrada: f(entrada), salida: f(salida) });
    expect(en('2026-12-24', '2026-12-26')).toBe('ocupada');
    expect(en('2026-12-27', '2026-12-28')).toBeNull();
  });

  it('quien ya está adentro pasa desde hoy a la que esté libre lo que falta', () => {
    const hoy = CALENDARIO.hoy;
    const alojada = { ...estadia(1, sumarDias(hoy, -2), sumarDias(hoy, 2)), alojado: true };
    const con = (entra: number, sale: number) =>
      habitacion({ habitacionId: 'otra' }, estadia(2, sumarDias(hoy, entra), sumarDias(hoy, sale)));
    const pasa = (h = habitacion({ habitacionId: 'otra' }), cambio = {}) =>
      porQueNoPasa(CALENDARIO, { ...alojada, ...cambio }, h);
    expect(pasa()).toBeNull();
    expect(pasa(con(-2, 0))).toBeNull();
    expect(pasa(con(1, 2))).toBe('ocupada');
    expect(pasa(con(2, 3))).toBeNull();
    expect(pasa(undefined, { salida: hoy })).toBe('sale-hoy');
    expect(pasa(undefined, { alojado: false })).toBe('sin-check-in');
    expect(pasa(undefined, { personas: 99 })).toBe('no-caben');
    expect(pasa(habitacion({ habitacionId: 'otra', estado: 'fuera-de-servicio' }))).toBe(
      'no-se-vende',
    );
  });
});
