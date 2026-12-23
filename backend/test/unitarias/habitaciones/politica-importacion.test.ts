import { describe, expect, it } from 'vitest';
import type { FilaImportada } from '../../../src/modulos/habitaciones/dominio/importacion';
import { prepararImportacion } from '../../../src/modulos/habitaciones/dominio/politica-importacion';
import { habitacion, piso, tipo, uuid } from './inventario-en-memoria';

/** Qué se crea de un Excel y qué hay por corregir (#78). */
const fila = (numero: string, resto: Partial<FilaImportada> = {}): FilaImportada => ({
  numero,
  tipo: 'Matrimonial',
  piso: null,
  ...resto,
});
const actual = {
  pisos: [piso(50, 'Piso 1')],
  tipos: [tipo(1, { nombre: 'Matrimonial' })],
  habitaciones: [habitacion(101)],
};
const preparar = (filas: readonly FilaImportada[], inventario = actual) => {
  let n = 1000;
  return prepararImportacion(filas, inventario, () => uuid(n++));
};
const varias = (cuantas: number, desde = 1000) =>
  Array.from({ length: cuantas }, (_, i) => fila(String(desde + i)));

describe('filas de un Excel', () => {
  it('usa los tipos y pisos que hay sin mirar mayúsculas ni espacios, y crea el piso nuevo una sola vez', () => {
    const r = preparar([
      fila('102', { tipo: '  MATRIMONIAL ', piso: 'piso  1' }),
      fila('201a', { piso: 'Piso 2' }),
      fila('202', { piso: 'PISO 2' }),
    ]);
    expect(r.ok && r.valor.pisos).toEqual([{ pisoId: uuid(1001), nombre: 'Piso 2' }]);
    expect(r.ok && r.valor.habitaciones.map((h) => [h.numero, h.tipoId, h.pisoId])).toEqual([
      ['102', uuid(1), uuid(50)],
      ['201A', uuid(1), uuid(1001)],
      ['202', uuid(1), uuid(1001)],
    ]);
  });

  it('la que ya existe no se toca ni es un error, aunque diga otro tipo o piso', () => {
    const r = preparar([fila('101', { tipo: 'Otro', piso: 'Piso 9' }), fila('102')]);
    expect(r.ok && r.valor.habitaciones.map((h) => h.numero)).toEqual(['102']);
    expect(r.ok && r.valor.pisos).toEqual([]);
  });

  it('dice todo lo que hay por corregir a la vez, con la celda', () => {
    const largo = 'P'.repeat(41);
    const r = preparar([
      fila('10/1', { tipo: 'Suite', piso: largo }),
      fila('102'),
      fila(' 102 '),
      fila('103', { tipo: '' }),
    ]);
    expect(!r.ok && r.error).toEqual([
      { fila: 0, campo: 'numero', codigo: 'habitacion.numero_invalido', valor: '10/1' },
      { fila: 0, campo: 'tipo', codigo: 'importacion.tipo_desconocido', valor: 'Suite' },
      { fila: 0, campo: 'piso', codigo: 'piso.nombre_invalido', valor: largo },
      { fila: 2, campo: 'numero', codigo: 'importacion.numero_duplicado', valor: ' 102 ' },
      { fila: 3, campo: 'tipo', codigo: 'importacion.tipo_desconocido', valor: '' },
    ]);
  });

  it('una existente repetida en el archivo también se marca: no se sabe cuál de las dos vale', () => {
    const r = preparar([fila('101'), fila('101')]);
    expect(!r.ok && r.error.map((f) => [f.fila, f.codigo])).toEqual([
      [1, 'importacion.numero_duplicado'],
    ]);
  });

  it('cuenta los topes con lo que ya hay: 500 habitaciones y 50 pisos', () => {
    expect(preparar(varias(499)).ok).toBe(true);
    const pasada = preparar(varias(500));
    expect(!pasada.ok && pasada.error).toEqual([
      { fila: null, campo: null, codigo: 'habitacion.tope_alcanzado', valor: null },
    ]);
    const enPisos = (cuantos: number) =>
      preparar(varias(cuantos).map((f, i) => ({ ...f, piso: `Nuevo ${i}` })));
    expect(enPisos(49).ok).toBe(true);
    const muchos = enPisos(50);
    expect(!muchos.ok && muchos.error[0]?.codigo).toBe('piso.tope_alcanzado');
  });
});
