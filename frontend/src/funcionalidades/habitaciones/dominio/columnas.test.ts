import { describe, expect, it } from 'vitest';

import { leerColumnas } from './columnas';
import type { FilaHoja } from './hoja';

const hoja = (...filas: readonly (readonly string[])[]): readonly FilaHoja[] =>
  filas.map((textos, i) => ({
    fila: i + 1,
    celdas: new Map(
      textos.flatMap((texto, c) => (texto ? [[c, { texto, esFecha: false }] as const] : [])),
    ),
  }));

describe('columnas de un Excel', () => {
  it.each([
    [['Número', 'Piso', 'Tipo de habitación']],
    [['N.º de habitación', 'PLANTA', 'Categoría']],
    [['Habitación', 'nivel', 'TIPO']],
    [['No.', 'Torre', 'Tipo habitación']],
  ])('reconoce los títulos %j', (titulos) => {
    const r = leerColumnas(hoja(titulos, ['101', '1', 'Doble']));
    expect(r.ok && r.valor).toEqual([
      { fila: 2, numero: { texto: '101', esFecha: false }, piso: '1', tipo: 'Doble' },
    ]);
  });

  it('el orden no importa y las notas en otras columnas no son filas', () => {
    const r = leerColumnas(hoja(['Tipo', 'Notas', 'Número'], ['', 'ojo'], ['Doble', '', '7']));
    expect(r.ok && r.valor).toMatchObject([{ fila: 3, tipo: 'Doble', piso: '' }]);
  });

  it('dice si faltan los títulos o las filas', () => {
    expect(leerColumnas(hoja(['101', '1', 'Doble']))).toMatchObject({ error: 'sin-columnas' });
    expect(leerColumnas(hoja(['Número', 'Tipo']))).toMatchObject({ error: 'sin-filas' });
    expect(leerColumnas([])).toMatchObject({ error: 'sin-filas' });
  });
});
