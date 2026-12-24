import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Dinero, repartirPorcentajes } from '../src/index.js';

const enPesos = (total: bigint, partes: readonly number[]) =>
  repartirPorcentajes(Dinero.dePesos(total), partes).map((d) => d.aTexto());

describe('repartirPorcentajes', () => {
  it('no parte un peso, y el que sobra va a una sola parte', () => {
    expect(enPesos(1n, [50, 50])).toEqual(['1.00', '0.00']);
    expect(enPesos(100_001n, [50, 50])).toEqual(['50001.00', '50000.00']);
  });

  it('34, 33 y 33 son tercios exactos, en cualquier orden y entre cinco cuentas', () => {
    expect(enPesos(10_000n, [34, 33, 33])).toEqual(['3334.00', '3333.00', '3333.00']);
    expect(enPesos(420_000n, [33, 0, 34, 0, 33])).toEqual([
      ...['140000.00', '0.00', '140000.00', '0.00', '140000.00'],
    ]);
    expect(enPesos(10_000n, [35, 33, 32])).toEqual(['3500.00', '3300.00', '3200.00']);
  });

  it('un total con centavos se reparte en centavos', () => {
    const partes = repartirPorcentajes(Dinero.deCentavos(101n), [50, 50]);
    expect(partes.map((d) => d.centavos)).toEqual([51n, 50n]);
  });

  it('siempre suma el total, y lo contrario se reparte igual en contra', () => {
    const cortes = fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 4, maxLength: 4 });
    fc.assert(
      fc.property(fc.bigInt({ min: 0n, max: 10n ** 12n }), cortes, (pesos, puntos) => {
        const orden = [0, ...puntos.sort((a, b) => a - b), 100];
        const partes = orden.slice(1).map((fin, i) => fin - (orden[i] ?? 0));
        const total = Dinero.dePesos(pesos);
        const [ida, vuelta] = [
          repartirPorcentajes(total, partes),
          repartirPorcentajes(total.negar(), partes),
        ];
        expect(ida.reduce((s, d) => s + d.centavos, 0n)).toBe(total.centavos);
        expect(ida.every((d, i) => d.centavos === -(vuelta[i]?.centavos ?? 1n))).toBe(true);
        expect(ida.every((d) => d.centavos % 100n === 0n)).toBe(true);
      }),
    );
  });

  it.each([[[50, 49]], [[101, -1]], [[]]])('%j no suma 100: es un error de programación', (p) => {
    expect(() => repartirPorcentajes(Dinero.dePesos(1n), p)).toThrow('sumar 100');
  });
});
