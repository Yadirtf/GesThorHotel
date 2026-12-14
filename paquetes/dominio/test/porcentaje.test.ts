import { describe, expect, it } from 'vitest';
import { Dinero, Porcentaje, porcentajeDePuntos } from '../src/index.js';

const porcentaje = (texto: string): Porcentaje => {
  const resultado = Porcentaje.deTexto(texto);
  if (!resultado.ok) throw new Error(resultado.error.mensaje);
  return resultado.valor;
};

describe('Porcentaje', () => {
  it('es inmutable también en tiempo de ejecución', () => {
    expect(Object.isFrozen(porcentajeDePuntos(19n))).toBe(true);
  });

  it.each([
    ['19', 190_000n, '19'],
    ['0,966', 9_660n, '0.966'],
    ['12.5', 125_000n, '12.5'],
    ['100', 1_000_000n, '100'],
    ['0', 0n, '0'],
    [' 5.0000 ', 50_000n, '5'],
  ])('lee "%s"', (texto, ppm, normalizado) => {
    const valor = porcentaje(texto);
    expect(valor.partesPorMillon).toBe(ppm);
    expect(valor.aTexto()).toBe(normalizado);
    expect(JSON.stringify({ tasa: valor })).toBe(`{"tasa":"${normalizado}"}`);
  });

  it.each(['abc', '1.23456', '', '1e2', '1.000.000', '1234', '+5'])(
    'rechaza el formato "%s"',
    (texto) => {
      const resultado = Porcentaje.deTexto(texto);
      expect(!resultado.ok && resultado.error.codigo).toBe('porcentaje.formato_invalido');
    },
  );

  it.each(['-1', '100.0001', '150'])('rechaza "%s" por estar fuera de 0 a 100', (texto) => {
    const resultado = Porcentaje.deTexto(texto);
    expect(!resultado.ok && resultado.error.codigo).toBe('porcentaje.fuera_de_rango');
  });

  it('crea constantes por puntos y por partes por millón', () => {
    expect(porcentajeDePuntos(19n).esIgualA(porcentaje('19'))).toBe(true);
    expect(Porcentaje.dePartesPorMillon(-1n).ok).toBe(false);
    expect(Porcentaje.dePartesPorMillon(1_000_001n).ok).toBe(false);
    expect(() => porcentajeDePuntos(-5n)).toThrow(RangeError);
  });

  it('calcula el IVA del 19 % con redondeo comercial al centavo', () => {
    const iva = porcentajeDePuntos(19n);
    expect(Dinero.dePesos(150_000n).porcentaje(iva).aTexto()).toBe('28500.00');
    // 0,19 × 0,13 = 0,0247 → 0,02; 0,19 × 0,50 = 0,095 → 0,10 (la mitad se aleja de cero)
    expect(Dinero.deCentavos(13n).porcentaje(iva).centavos).toBe(2n);
    expect(Dinero.deCentavos(50n).porcentaje(iva).centavos).toBe(10n);
    expect(Dinero.deCentavos(-50n).porcentaje(iva).centavos).toBe(-10n);
  });

  it('respeta el modo de redondeo pedido', () => {
    const cincoPorCiento = porcentajeDePuntos(5n);
    // 5 % de 0,50 = 0,025 → 0,03 (alejada), 0,02 (par), 0,02 (truncar)
    const monto = Dinero.deCentavos(50n);
    expect(monto.porcentaje(cincoPorCiento).centavos).toBe(3n);
    expect(monto.porcentaje(cincoPorCiento, 'mitad-par').centavos).toBe(2n);
    expect(monto.porcentaje(cincoPorCiento, 'truncar').centavos).toBe(2n);
  });

  it('aplica tarifas por mil como el ICA (9,66 ‰)', () => {
    expect(Dinero.dePesos(1_000_000n).porcentaje(porcentaje('0.966')).aTexto()).toBe('9660.00');
  });
});
