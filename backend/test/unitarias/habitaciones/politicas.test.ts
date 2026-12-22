import { describe, expect, it } from 'vitest';
import {
  AMENIDADES,
  type Camas,
  MAXIMO_PISOS,
  MAXIMO_TIPOS,
} from '../../../src/modulos/habitaciones/dominio/inventario';
import {
  leerNumeroHabitacion,
  ordenNatural,
} from '../../../src/modulos/habitaciones/dominio/numero-habitacion';
import {
  validarNombrePiso,
  validarPisoNuevo,
} from '../../../src/modulos/habitaciones/dominio/politica-pisos';
import {
  validarCambiosTipo,
  validarTipoNuevo,
} from '../../../src/modulos/habitaciones/dominio/politica-tipos';
import { piso, tipo } from './inventario-en-memoria';

const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const serie = <T>(n: number, crear: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => crear(i + 1));

describe('número de habitación', () => {
  it.each([
    ['101', '101'],
    ['  a-12 ', 'A-12'],
    ['cabaña   3', 'CABAÑA 3'],
    ['n\u0303ame', 'ÑAME'],
    ['0101', '0101'],
    ['1'.repeat(20), '1'.repeat(20)],
  ])('%j se guarda como %j', (texto, esperado) => {
    expect(leerNumeroHabitacion(texto)).toBe(esperado);
  });

  it.each([
    '',
    '   ',
    '-1',
    '1-',
    '1--2',
    '1.2',
    '1/2',
    '1\n2',
    '1\u0000',
    '1\u202e2',
    '1\u200b2',
    '１０１',
    '1'.repeat(21),
    '<b>1</b>',
  ])('%j no sirve', (texto) => expect(leerNumeroHabitacion(texto)).toBeNull());

  it('ordena como una persona: la 2 antes que la 10', () => {
    expect(['10', '2', 'A-10', 'A-9'].sort(ordenNatural)).toEqual(['2', '10', 'A-9', 'A-10']);
  });
});

describe('tipos de habitación', () => {
  const con = (cambios: object) => codigo(validarTipoNuevo(tipo(1, cambios), []));

  it.each<[Camas, string]>([
    [{}, 'tipo_habitacion.camas_invalidas'],
    [{ doble: 0 }, 'tipo_habitacion.camas_invalidas'],
    [{ doble: 1.5 }, 'tipo_habitacion.camas_invalidas'],
    [{ doble: 11 }, 'tipo_habitacion.camas_invalidas'],
    [{ doble: 10, sencilla: 10, king: 1 }, 'tipo_habitacion.camas_invalidas'],
    [{ doble: 1 }, 'ok'],
    [{ doble: 10, sencilla: 10 }, 'ok'],
  ])('camas %j: %s', (camas, esperado) => expect(con({ camas })).toBe(esperado));

  it.each([
    [0, 'tipo_habitacion.capacidad_invalida'],
    [21, 'tipo_habitacion.capacidad_invalida'],
    [1, 'ok'],
    [20, 'ok'],
  ])('capacidad %i: %s', (capacidad, esperado) => expect(con({ capacidad })).toBe(esperado));

  it('amenidades sin repetir y en el orden de la lista', () => {
    const r = validarTipoNuevo(tipo(1, { amenidades: ['nevera', 'televisor', 'nevera'] }), []);
    expect(r.ok && r.valor.tipo.amenidades).toEqual(['televisor', 'nevera']);
    expect(con({ amenidades: AMENIDADES })).toBe('ok');
  });

  it('nombre único sin mirar mayúsculas; el mismo id con otros datos no pisa nada', () => {
    const previos = [tipo(1, { nombre: 'Doble' })];
    expect(codigo(validarTipoNuevo(tipo(2, { nombre: ' DOBLE ' }), previos))).toBe(
      'tipo_habitacion.nombre_repetido',
    );
    expect(codigo(validarTipoNuevo(tipo(1, { nombre: 'Suite' }), previos))).toBe(
      'tipo_habitacion.id_en_uso',
    );
    const igual = validarTipoNuevo(tipo(1, { nombre: 'Doble' }), previos);
    expect(igual.ok && igual.valor.repetido).toBe(true);
    expect(con({ nombre: 'x' })).toBe('tipo_habitacion.nombre_invalido');
  });

  it('el tope no estorba un reintento ni una edición', () => {
    const llenos = serie(MAXIMO_TIPOS, (n) => tipo(n));
    expect(codigo(validarTipoNuevo(tipo(99), llenos))).toBe('tipo_habitacion.tope_alcanzado');
    expect(codigo(validarTipoNuevo(tipo(1), llenos))).toBe('ok');
    const r = validarCambiosTipo(llenos[0]!, { capacidad: 3 }, llenos);
    expect(r.ok && r.valor.campos).toEqual(['capacidad']);
    expect(codigo(validarCambiosTipo(llenos[0]!, { nombre: 'tipo 2' }, llenos))).toBe(
      'tipo_habitacion.nombre_repetido',
    );
  });
});

describe('pisos', () => {
  it('nombre válido, único y con tope', () => {
    const llenos = serie(MAXIMO_PISOS, (n) => piso(n));
    expect(codigo(validarPisoNuevo(piso(99, ' '), []))).toBe('piso.nombre_invalido');
    expect(codigo(validarPisoNuevo(piso(99, 'x'.repeat(41)), []))).toBe('piso.nombre_invalido');
    expect(codigo(validarPisoNuevo(piso(99, 'PISO 1'), llenos))).toBe('piso.nombre_repetido');
    expect(codigo(validarPisoNuevo(piso(99), llenos))).toBe('piso.tope_alcanzado');
    expect(codigo(validarNombrePiso(llenos[0]!, 'piso 1', llenos))).toBe('ok');
    expect(codigo(validarNombrePiso(llenos[0]!, 'Piso 2', llenos))).toBe('piso.nombre_repetido');
  });
});
