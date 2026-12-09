import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Dinero, MAX_PARTES, repartirEnPartes, repartirProporcional } from '../src/index.js';

const centavosDe = (partes: readonly Dinero[]): bigint[] => partes.map((parte) => parte.centavos);
const sumar = (partes: readonly Dinero[]): bigint =>
  partes.reduce((suma, parte) => suma + parte.centavos, 0n);

const montos = fc.bigInt({ min: -(10n ** 18n - 1n), max: 10n ** 18n - 1n });
const pesosValidos = fc
  .array(fc.bigInt({ min: 0n, max: 10n ** 12n }), { minLength: 1, maxLength: 50 })
  .filter((pesos) => pesos.some((peso) => peso > 0n));

describe('repartirEnPartes', () => {
  it('reparte 100,00 en 3 y da el centavo sobrante a la primera parte', () => {
    const resultado = repartirEnPartes(Dinero.dePesos(100n), 3);
    expect(resultado.ok && centavosDe(resultado.valor)).toEqual([3_334n, 3_333n, 3_333n]);
  });

  it('reparte montos negativos con el mismo criterio', () => {
    const resultado = repartirEnPartes(Dinero.deCentavos(-100n), 3);
    expect(resultado.ok && centavosDe(resultado.valor)).toEqual([-34n, -33n, -33n]);
  });

  it.each([0, -1, 1.5, Number.NaN, MAX_PARTES + 1])('rechaza %s partes', (partes) => {
    const resultado = repartirEnPartes(Dinero.dePesos(1n), partes);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.error.codigo).toBe('dinero.reparto_invalido');
  });

  it('propiedad: repartir y sumar devuelve el total exacto, con partes que difieren a lo más en 1 centavo', () => {
    fc.assert(
      fc.property(montos, fc.integer({ min: 1, max: 200 }), (centavos, partes) => {
        const resultado = repartirEnPartes(Dinero.deCentavos(centavos), partes);
        if (!resultado.ok) return false;
        const valores = centavosDe(resultado.valor);
        const maximo = valores.reduce((a, b) => (b > a ? b : a));
        const minimo = valores.reduce((a, b) => (b < a ? b : a));
        return (
          valores.length === partes && sumar(resultado.valor) === centavos && maximo - minimo <= 1n
        );
      }),
    );
  });
});

describe('repartirProporcional', () => {
  it('prorratea un pago según los cargos (mayor resto)', () => {
    // 100,00 entre pesos 1:1:1:2 → 20; 20; 20; 40
    const exacto = repartirProporcional(Dinero.dePesos(100n), [1n, 1n, 1n, 2n]);
    expect(exacto.ok && centavosDe(exacto.valor)).toEqual([2_000n, 2_000n, 2_000n, 4_000n]);
    // 0,10 entre 3:3:4 → 0,03; 0,03; 0,04
    const conResto = repartirProporcional(Dinero.deCentavos(10n), [3n, 3n, 4n]);
    expect(conResto.ok && centavosDe(conResto.valor)).toEqual([3n, 3n, 4n]);
    // 0,05 entre 1:1:1 → el resto (2) va a las dos primeras
    const empate = repartirProporcional(Dinero.deCentavos(5n), [1n, 1n, 1n]);
    expect(empate.ok && centavosDe(empate.valor)).toEqual([2n, 2n, 1n]);
  });

  it('da 0 a las partes con peso 0', () => {
    const resultado = repartirProporcional(Dinero.deCentavos(7n), [0n, 1n, 0n, 1n]);
    expect(resultado.ok && centavosDe(resultado.valor)).toEqual([0n, 4n, 0n, 3n]);
  });

  it.each([
    [[]],
    [[0n, 0n]],
    [[1n, -1n]],
    [[10n ** 18n + 1n]],
    [Array.from({ length: MAX_PARTES + 1 }, () => 1n)],
  ])('rechaza pesos inválidos', (pesos) => {
    const resultado = repartirProporcional(Dinero.dePesos(1n), pesos);
    expect(resultado.ok).toBe(false);
  });

  it('propiedad: la suma es el total exacto y ninguna parte se aleja más de 1 centavo de su cuota ideal', () => {
    fc.assert(
      fc.property(montos, pesosValidos, (centavos, pesos) => {
        const resultado = repartirProporcional(Dinero.deCentavos(centavos), pesos);
        if (!resultado.ok) return false;
        const sumaPesos = pesos.reduce((a, b) => a + b, 0n);
        const dentroDeCuota = resultado.valor.every((parte, i) => {
          const ideal = centavos * (pesos[i] ?? 0n); // cuota ideal × sumaPesos
          const diferencia = parte.centavos * sumaPesos - ideal;
          return (diferencia < 0n ? -diferencia : diferencia) < sumaPesos;
        });
        return sumar(resultado.valor) === centavos && dentroDeCuota;
      }),
    );
  });

  it('propiedad: conserva la moneda y el signo del total', () => {
    fc.assert(
      fc.property(montos, pesosValidos, (centavos, pesos) => {
        const resultado = repartirProporcional(Dinero.deCentavos(centavos), pesos);
        return (
          resultado.ok &&
          resultado.valor.every(
            (parte) =>
              Dinero.deCentavos(parte.centavos).esIgualA(parte) &&
              (centavos < 0n ? parte.centavos <= 0n : parte.centavos >= 0n),
          )
        );
      }),
    );
  });
});
