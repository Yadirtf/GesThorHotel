import { describe, expect, it } from 'vitest';

import type { FilaEscrita } from './columnas';
import type { Inventario } from './inventario';
import { revisarFilas } from './revisar-filas';

const doble = { tipoId: 't1', nombre: 'Doble', capacidad: 2, camas: { doble: 1 }, amenidades: [] };
const habitacion = (numero: string) => ({
  habitacionId: numero,
  numero,
  tipoId: 't1',
  pisoId: null,
  estado: 'activa' as const,
});
const SEDE: Inventario = {
  pisos: [{ pisoId: 'p1', nombre: 'Piso 1' }],
  tipos: [doble],
  habitaciones: [habitacion('101')],
};
/** Filas desde la 2, como en Excel. */
const filas = (...escritas: readonly [numero: string, tipo: string, piso?: string][]) =>
  escritas.map(([texto, tipo, piso = ''], i): FilaEscrita => ({
    fila: i + 2,
    numero: { texto, esFecha: false },
    tipo,
    piso,
  }));
const textos = (escritas: readonly FilaEscrita[], sede = SEDE) =>
  revisarFilas(escritas, sede).errores.map(({ fila, texto }) => `${fila}: ${texto}`);

describe('revisar las filas de un Excel', () => {
  it('usa los nombres de la sede y entiende «2» como «Piso 2»', () => {
    const r = revisarFilas(
      filas(
        ['101', 'Otra'],
        ['102', ' doble ', '1'],
        ['a-3', 'DOBLE', '2'],
        ['4', 'Doble', 'piso 2'],
      ),
      SEDE,
    );
    expect(r).toMatchObject({ existentes: ['101'], filasMalas: 0, tope: null });
    expect(r.porCrear).toEqual([
      { fila: 3, numero: '102', tipo: 'Doble', piso: 'Piso 1' },
      { fila: 4, numero: 'A-3', tipo: 'Doble', piso: 'Piso 2' },
      { fila: 5, numero: '4', tipo: 'Doble', piso: 'Piso 2' },
    ]);
    expect([...r.pisosNuevos]).toEqual(['Piso 2']);
  });

  it('si el piso se llama «2», «Piso 2» es ese mismo', () => {
    const sede = { ...SEDE, pisos: [{ pisoId: 'p2', nombre: '2' }] };
    const r = revisarFilas(filas(['1', 'Doble', 'Piso 2'], ['2', 'Doble', '2']), sede);
    expect(r.porCrear.map((f) => f.piso)).toEqual(['2', '2']);
    expect(r.pisosNuevos.size).toBe(0);
  });

  it('quita lo invisible que se pega de otra parte', () => {
    const r = revisarFilas(filas(['\u200b103\u00a0', 'Do\u200dble', '\ufeffTorre  A']), SEDE);
    expect(r.porCrear).toEqual([{ fila: 2, numero: '103', tipo: 'Doble', piso: 'Torre A' }]);
  });

  it('dice todo lo que está mal de una vez, con la fila de Excel', () => {
    expect(
      textos(
        filas(
          ['', 'Doble'],
          ['10/1', ''],
          ['105', 'Doble', 'x'.repeat(41)],
          ['105', 'Doble', '--'],
          ['x'.repeat(40), 'Doble'],
        ),
      ),
    ).toEqual([
      '2: falta el número.',
      '3: «10/1» no sirve. Usa letras, números, espacios o guiones, hasta 20 caracteres.',
      '3: falta el tipo.',
      '4: el nombre del piso pasa de 40 caracteres.',
      '5: la 105 está repetida; también está en la fila 4.',
      '5: «--» no sirve como nombre de piso. Usa letras o números.',
      `6: «${'x'.repeat(30)}…» no sirve. Usa letras, números, espacios o guiones, hasta 20 caracteres.`,
    ]);
    const fecha = { fila: 9, numero: { texto: '46054', esFecha: true }, tipo: 'Doble', piso: '' };
    expect(textos([fecha])[0]).toMatch(/^9: Excel convirtió el número en fecha/);
  });

  it('agrupa las filas de un tipo que falta, y al crearlo quedan listas', () => {
    const escritas = filas(['201', 'Suite'], ['202', 'suite'], ['203', 'Doble']);
    const r = revisarFilas(escritas, SEDE);
    expect(r.tiposFaltantes).toEqual([{ nombre: 'Suite', filas: [2, 3] }]);
    expect(r).toMatchObject({ filasMalas: 2, errores: [] });
    const conSuite = { ...SEDE, tipos: [doble, { ...doble, tipoId: 't2', nombre: 'Suite' }] };
    expect(revisarFilas(escritas, conSuite)).toMatchObject({ filasMalas: 0, tiposFaltantes: [] });
  });

  it('avisa si no caben en la sede', () => {
    const muchas = (n: number, piso?: (i: number) => string) =>
      filas(
        ...Array.from(
          { length: n },
          (_, i) => [`X${i}`, 'Doble', piso?.(i) ?? ''] as [string, string, string],
        ),
      );
    const vacia = { ...SEDE, habitaciones: [] };
    expect(revisarFilas(muchas(499), SEDE).tope).toBeNull();
    expect(revisarFilas(muchas(500), SEDE).tope).toBe(
      'Tienes 1 y el máximo por sede es 500: sobra 1.',
    );
    expect(revisarFilas(muchas(502), vacia).tope).toBe('El máximo por sede es 500: sobran 2.');
    expect(
      revisarFilas(
        muchas(51, (i) => `Torre ${i}`),
        SEDE,
      ).tope,
    ).toBe('El máximo por sede es 50 pisos: sobran 2.');
  });
});
