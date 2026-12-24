import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  aTiempoDeDeshacer,
  dejaDeValer,
  impideLlegar,
  primeraNocheDe,
} from '../../../src/modulos/reservas/dominio/llegada';

const f = (texto: string) => texto as Fecha;
const noches = { entrada: f('2027-01-10'), salida: f('2027-01-13') };

/** Cuándo se hace un check-in y desde qué noche cuenta (#98). */
describe('qué día se puede', () => {
  it.each([
    ['2027-01-09', 'llegada.aun_no_es_el_dia'],
    ['2027-01-10', null],
    ['2027-01-13', null],
    ['2027-01-14', 'llegada.fuera_de_fechas'],
  ])('el %s: %s', (hoy, esperado) => {
    expect(impideLlegar(noches, f(hoy))).toBe(esperado);
  });
});

describe('la primera noche', () => {
  it.each([
    ['el día de entrada', '2027-01-10', '15:00', false, '2027-01-10'],
    ['el día de entrada, de madrugada', '2027-01-10', '02:00', false, '2027-01-10'],
    ['llega pasada la medianoche', '2027-01-11', '04:59', false, '2027-01-10'],
    ['llega al otro día', '2027-01-11', '05:00', false, '2027-01-11'],
    ['llega el día en que sale', '2027-01-13', '09:00', false, '2027-01-12'],
    ['ya estaba y no se anotó', '2027-01-12', '09:00', true, '2027-01-10'],
  ])('%s', (_, fecha, hora, yaEstaba, esperada) => {
    expect(primeraNocheDe(noches, { fecha: f(fecha), hora }, yaEstaba)).toBe(esperada);
  });
});

it('una limpieza vale hasta la siguiente salida; la de la madrugada es del día anterior', () => {
  const marcada = (texto: string | null) =>
    dejaDeValer({ estado: 'limpia', marcadaEn: texto === null ? null : new Date(texto) });
  // 5:00 y 4:59 en el hotel.
  expect(marcada('2027-01-10T10:00:00Z')).toBe('2027-01-11');
  expect(marcada('2027-01-10T09:59:00Z')).toBe('2027-01-10');
  expect(marcada(null)).toBeNull();
});

it('recepción tiene una hora exacta para deshacer', () => {
  const llegada = {
    ...{ llegadaId: 'l', huespedId: null, primeraNoche: noches.entrada },
    registradaEn: new Date('2027-01-10T20:00:00Z'),
  };
  expect(aTiempoDeDeshacer(llegada, new Date('2027-01-10T21:00:00Z'))).toBe(true);
  expect(aTiempoDeDeshacer(llegada, new Date('2027-01-10T21:00:00.001Z'))).toBe(false);
});
