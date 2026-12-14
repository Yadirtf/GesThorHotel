import { describe, expect, it } from 'vitest';
import { alcanzables, buscarCiclo } from '../src/grafo.js';

// d depende de b y c, que dependen de a: un rombo.
const grafo: Readonly<Record<string, readonly string[]>> = {
  a: [],
  b: ['a'],
  c: ['a'],
  d: ['b', 'c'],
};
const vecinos = (codigo: string): readonly string[] => grafo[codigo] ?? [];

describe('grafo de dependencias', () => {
  it('recorre un rombo sin repetir nodos', () => {
    expect([...alcanzables('d', vecinos)].sort()).toEqual(['a', 'b', 'c']);
    expect(alcanzables('a', vecinos)).toEqual([]);
  });

  it('un rombo no es un ciclo; un código fuera del grafo es una hoja', () => {
    expect(buscarCiclo(new Map(Object.entries(grafo)))).toBeNull();
    expect(buscarCiclo(new Map([['x', ['fuera']]]))).toBeNull();
    expect(
      buscarCiclo(
        new Map([
          ['x', ['y']],
          ['y', ['x']],
        ]),
      ),
    ).toBe('x');
  });
});
