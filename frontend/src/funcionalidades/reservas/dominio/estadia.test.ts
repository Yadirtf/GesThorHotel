import { leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { leerEstadia, moverEntrada, validarFechas } from './estadia';
import type { Estadia } from './reserva';
import { textoEstadia } from './textos-reserva';

const f = (texto: string) => leerFecha(texto) as NonNullable<ReturnType<typeof leerFecha>>;
const HOY = f('2026-12-22');
const de = (entrada: string, salida: string) => ({ entrada, salida });

describe('fechas de una reserva', () => {
  it.each([
    [de('', '2026-12-23'), { entrada: 'Elige la fecha de entrada.' }],
    [de('2026-12-20', '2026-12-23'), { entrada: 'Esa entrada ya pasó. Elige otra fecha.' }],
    [
      de('2028-12-22', '2028-12-23'),
      { entrada: 'Puedes reservar hasta con dos años de anticipación.' },
    ],
    [de('2026-12-22', '2026-12-22'), { salida: 'La salida va después de la entrada.' }],
    [de('2026-12-22', ''), { salida: 'La salida va después de la entrada.' }],
    [de('2026-12-22', '2027-12-24'), { salida: 'Una reserva puede tener hasta 366 noches.' }],
    [de('2026-12-22', '2027-12-23'), {}],
    [de('2026-12-21', '2026-12-22'), {}],
  ])('%o', (fechas, errores) => {
    expect(validarFechas(fechas, HOY)).toEqual(errores);
    expect(leerEstadia(fechas, HOY) === null).toBe(Object.keys(errores).length > 0);
  });

  it('mover la entrada conserva las noches; a medio escribir no toca la salida', () => {
    const previas = de('2026-12-30', '2027-01-02');
    const mover = (antes: ReturnType<typeof de>, nueva: string) => moverEntrada(antes, nueva, null);
    expect(mover(previas, '2027-02-27')).toMatchObject(de('2027-02-27', '2027-03-02'));
    expect(mover(previas, '')).toMatchObject(de('', '2027-01-02'));
    expect(mover(de('2026-12-30', ''), '2027-01-01')).toMatchObject(de('2027-01-01', ''));
  });

  it('teclear el mes pasa por vacío y por enero, y al final quedan las mismas noches', () => {
    let fechas: ReturnType<typeof moverEntrada> = {
      ...de('2026-12-27', '2026-12-30'),
      noches: null,
    };
    for (const tecla of ['', '2026-01-27', '2026-12-27', '', '2027-02-01']) {
      fechas = moverEntrada(fechas, tecla, fechas.noches);
    }
    expect(fechas).toEqual({ ...de('2027-02-01', '2027-02-04'), noches: 3 });
  });

  it.each([
    ['2026-12-25', '2026-12-27', '2 noches: del viernes 25 al domingo 27 de diciembre'],
    ['2026-11-30', '2026-12-01', '1 noche: del lunes 30 de noviembre al martes 1 de diciembre'],
    ['2027-01-04', '2027-01-05', '1 noche: del lunes 4 al martes 5 de enero de 2027'],
    [
      '2026-12-31',
      '2027-01-01',
      '1 noche: del jueves 31 de diciembre al viernes 1 de enero de 2027',
    ],
  ])('se dicen sin repetir: %s a %s', (entrada, salida, texto) => {
    const estadia: Estadia = { entrada: f(entrada), salida: f(salida) };
    expect(textoEstadia(estadia, HOY)).toBe(texto);
  });
});
