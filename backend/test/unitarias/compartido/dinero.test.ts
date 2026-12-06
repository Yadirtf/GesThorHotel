import { describe, expect, it } from 'vitest';
import { Dinero } from '../../../src/compartido/dominio/dinero';

const desde = (texto: string): Dinero => {
  const resultado = Dinero.deTexto(texto);
  if (!resultado.ok) throw new Error(resultado.error.mensaje);
  return resultado.valor;
};

describe('Dinero', () => {
  it('convierte texto decimal a centavos exactos', () => {
    expect(desde('125000.5').centavos).toBe(12_500_050n);
    expect(desde('-3.07').centavos).toBe(-307n);
    expect(desde('99').aTexto()).toBe('99.00');
  });

  it('rechaza formatos inválidos sin lanzar excepciones', () => {
    for (const texto of ['1,5', 'abc', '1.234', '']) {
      const resultado = Dinero.deTexto(texto);
      expect(resultado.ok).toBe(false);
    }
  });

  it('suma y resta sin perder precisión (0.1 + 0.2 = 0.30)', () => {
    const suma = desde('0.1').sumar(desde('0.2'));
    expect(suma.ok && suma.valor.aTexto()).toBe('0.30');
    const resta = desde('0.1').restar(desde('0.3'));
    expect(resta.ok && resta.valor.aTexto()).toBe('-0.20');
    expect(resta.ok && resta.valor.esNegativo()).toBe(true);
  });

  it('maneja montos mayores que Number.MAX_SAFE_INTEGER', () => {
    const grande = Dinero.deCentavos(9_007_199_254_740_993n);
    expect(grande.aTexto()).toBe('90071992547409.93');
  });

  it('compara por valor y moneda', () => {
    expect(desde('10').esIgualA(Dinero.deCentavos(1000n))).toBe(true);
    expect(Dinero.cero().esIgualA(desde('0.01'))).toBe(false);
  });

  it('no opera monedas distintas', () => {
    const extranjero = Dinero.deCentavos(100n, 'USD' as never);
    expect(Dinero.cero().sumar(extranjero).ok).toBe(false);
    expect(Dinero.cero().restar(extranjero).ok).toBe(false);
  });
});
