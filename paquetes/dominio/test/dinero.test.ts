import { describe, expect, it } from 'vitest';
import { Dinero, formatearDinero } from '../src/index.js';

const desde = (texto: string): Dinero => {
  const resultado = Dinero.deTexto(texto);
  if (!resultado.ok) throw new Error(resultado.error.mensaje);
  return resultado.valor;
};

/** Normaliza espacios duros de Intl para comparar textos. */
const normalizar = (texto: string): string => texto.replace(/\s/gu, ' ');

describe('Dinero', () => {
  it.each([
    ['125000.5', 12_500_050n, '125000.50'],
    ['12500,05', 1_250_005n, '12500.05'],
    [' -80.25 ', -8_025n, '-80.25'],
    ['-3.07', -307n, '-3.07'],
    ['99', 9_900n, '99.00'],
    ['9999999999999999.99', 999_999_999_999_999_999n, '9999999999999999.99'],
  ])('lee el texto "%s" sin pasar por float', (texto, centavos, normalizado) => {
    const dinero = desde(texto);
    expect(dinero.centavos).toBe(centavos);
    expect(dinero.aTexto()).toBe(normalizado);
  });

  it.each(['', 'abc', '1.234', '12.5.0', '1e5', '1.000,50', '12345678901234567', '+5'])(
    'rechaza el texto inválido "%s" sin lanzar excepciones',
    (texto) => {
      const resultado = Dinero.deTexto(texto);
      expect(resultado.ok).toBe(false);
      if (!resultado.ok) expect(resultado.error.codigo).toBe('dinero.formato_invalido');
    },
  );

  it('es inmutable también en tiempo de ejecución', () => {
    const monto = Dinero.dePesos(1n);
    expect(Object.isFrozen(monto)).toBe(true);
    expect(() => {
      (monto as { centavos: bigint }).centavos = 0n;
    }).toThrow(TypeError);
  });

  it('suma y resta sin perder precisión (0,10 + 0,20 = 0,30)', () => {
    expect(desde('0.1').sumar(desde('0.2')).aTexto()).toBe('0.30');
    expect(desde('0.1').restar(desde('0.3')).aTexto()).toBe('-0.20');
  });

  it('multiplica, niega y convierte pesos', () => {
    expect(Dinero.dePesos(150_000n).multiplicar(3n).esIgualA(Dinero.dePesos(450_000n))).toBe(true);
    expect(Dinero.dePesos(5n).negar().centavos).toBe(-500n);
    expect(Dinero.cero().esCero()).toBe(true);
  });

  it('maneja montos mayores que Number.MAX_SAFE_INTEGER', () => {
    const grande = Dinero.deCentavos(9_007_199_254_740_993n);
    expect(grande.sumar(Dinero.deCentavos(1n)).centavos).toBe(9_007_199_254_740_994n);
    expect(grande.aTexto()).toBe('90071992547409.93');
  });

  it('compara por valor', () => {
    const diez = desde('10');
    expect(diez.compararCon(desde('9.99'))).toBe(1);
    expect(diez.compararCon(Dinero.deCentavos(1000n))).toBe(0);
    expect(diez.compararCon(desde('10.01'))).toBe(-1);
    expect(diez.esMayorQue(desde('9.99'))).toBe(true);
    expect(diez.esMenorQue(desde('9.99'))).toBe(false);
    expect(desde('-0.01').esNegativo()).toBe(true);
    expect(Dinero.cero().esIgualA(desde('0.01'))).toBe(false);
  });

  it('redondea a pesos enteros para cobros en efectivo', () => {
    expect(desde('1250.50').redondearAPesos().aTexto()).toBe('1251.00');
    expect(desde('1250.49').redondearAPesos().aTexto()).toBe('1250.00');
    expect(desde('-1250.50').redondearAPesos().aTexto()).toBe('-1251.00');
    expect(desde('1250.50').redondearAPesos('mitad-par').aTexto()).toBe('1250.00');
  });

  it('viaja en JSON como texto decimal exacto (bigint no se serializa)', () => {
    expect(JSON.stringify({ total: desde('125000.5') })).toBe('{"total":"125000.50"}');
  });

  it('rechaza negativos cuando el monto viene del cliente', () => {
    expect(Dinero.deTextoNoNegativo('80.25').ok).toBe(true);
    expect(Dinero.deTextoNoNegativo('0').ok).toBe(true);
    const negativo = Dinero.deTextoNoNegativo('-80.25');
    expect(!negativo.ok && negativo.error.codigo).toBe('dinero.negativo');
    const invalido = Dinero.deTextoNoNegativo('abc');
    expect(!invalido.ok && invalido.error.codigo).toBe('dinero.formato_invalido');
  });

  it('no copia la entrada del usuario en el mensaje de error', () => {
    const resultado = Dinero.deTexto(`1234 5678 9012 3456 ${'9'.repeat(1_000)}`);
    expect(!resultado.ok && resultado.error.mensaje).toBe('El monto no es un número válido');
  });

  it('protege sus invariantes: bigint, moneda conocida y rango de numeric(18,2)', () => {
    expect(() => Dinero.deCentavos(1.5 as never)).toThrow(TypeError);
    expect(() => Dinero.deCentavos(1n, 'USD' as never)).toThrow(TypeError);
    const maximo = Dinero.deCentavos(10n ** 18n - 1n);
    expect(maximo.negar().centavos).toBe(-(10n ** 18n - 1n));
    expect(() => maximo.sumar(Dinero.deCentavos(1n))).toThrow(RangeError);
    expect(() => maximo.multiplicar(2n)).toThrow(RangeError);
  });

  it('formatea en pesos colombianos sin convertir a float', () => {
    expect(normalizar(formatearDinero(Dinero.dePesos(1_250_000n)))).toBe('$ 1.250.000');
    expect(normalizar(formatearDinero(desde('12500.5')))).toBe('$ 12.500,50');
    expect(normalizar(formatearDinero(desde('-80.25')))).toBe('-$ 80,25');
    expect(normalizar(formatearDinero(desde('90071992547409.93')))).toBe('$ 90.071.992.547.409,93');
  });
});

describe('promedio en pesos enteros', () => {
  const pesos = (n: bigint) => Dinero.dePesos(n);
  it('redondea una sola vez', () => {
    expect(pesos(100_000n).promedioEnPesos(3n).aTexto()).toBe('33333.00');
    expect(pesos(200_000n).promedioEnPesos(3n).aTexto()).toBe('66667.00');
    // 1,00 entre 201 partes por centavo: 0,4975 pesos. Con dos redondeos daría 1.
    expect(Dinero.deCentavos(9_950n).promedioEnPesos(200n).aTexto()).toBe('0.00');
    expect(Dinero.deCentavos(100n).promedioEnPesos(2n).aTexto()).toBe('1.00');
  });
  it('sin partes es un error de programación', () => {
    expect(() => pesos(1n).promedioEnPesos(0n)).toThrow(RangeError);
  });
});
