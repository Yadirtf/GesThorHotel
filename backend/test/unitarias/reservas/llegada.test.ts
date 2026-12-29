import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  impideDeshacer,
  dejaDeValer,
  impideLlegar,
  primeraNocheDe,
} from '../../../src/modulos/reservas/dominio/llegada';

const f = (texto: string) => texto as Fecha;
const noches = { entrada: f('2027-01-10'), salida: f('2027-01-13') };

/** Cuándo se hace un check-in y desde qué noche cuenta (#98). */
describe('qué día se puede', () => {
  it.each([
    ['2027-01-09', false, 'llegada.aun_no_es_el_dia'],
    ['2027-01-09', true, 'llegada.aun_no_es_el_dia'],
    ['2027-01-10', false, null],
    ['2027-01-13', false, null],
    ['2027-01-14', false, 'llegada.fuera_de_fechas'],
    // Durmió y nadie lo anotó: sin su llegada no se puede hacer el check-out.
    ['2027-01-20', true, null],
    ['2027-01-21', true, 'llegada.fuera_de_fechas'],
  ])('el %s, ya estaba %s: %s', (hoy, yaEstaba, esperado) => {
    expect(impideLlegar(noches, f(hoy), yaEstaba)).toBe(esperado);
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

describe('deshacer', () => {
  const anotada = (registradaEn: string) => ({
    ...{ llegadaId: 'l', huespedId: null, primeraNoche: noches.entrada },
    registradaEn: new Date(registradaEn),
  });
  const [ATIEMPO, TARDE] = ['2027-01-10T21:00:00Z', '2027-01-10T21:00:00.001Z'];
  it.each([
    [ATIEMPO, false, null],
    [TARDE, false, 'llegada.plazo_para_deshacer'],
    // La medianoche del hotel que cierra el día de salida.
    ['2027-01-14T04:59:59Z', true, null],
    ['2027-01-14T05:00:00Z', true, 'reserva.ya_termino'],
  ])('la anotada a tiempo, a las %s, supervisa %s: %s', (ahora, supervisa, esperado) => {
    const llegada = anotada('2027-01-10T20:00:00Z');
    expect(impideDeshacer(llegada, noches.salida, new Date(ahora), supervisa)).toBe(esperado);
  });

  it.each([
    ['2027-01-16T21:00:00Z', false, null],
    ['2027-01-16T21:00:01Z', false, 'llegada.plazo_para_deshacer'],
    ['2027-01-18T04:59:59Z', true, null],
    ['2027-01-18T05:00:00Z', true, 'reserva.ya_termino'],
  ])('la que se anotó después de la salida, a las %s, supervisa %s: %s', (ahora, sup, esperado) => {
    const llegada = anotada('2027-01-16T20:00:00Z');
    expect(impideDeshacer(llegada, noches.salida, new Date(ahora), sup)).toBe(esperado);
  });
});
