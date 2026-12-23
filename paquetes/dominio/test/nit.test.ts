import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Nit, digitoVerificacion } from '../src/index.js';

const leer = (texto: string) => {
  const r = Nit.deTexto(texto);
  return r.ok ? r.valor.aTexto() : r.error.codigo;
};

describe('Nit', () => {
  it.each([
    ['800197268', 4], // DIAN
    ['890903938', 8], // Bancolombia
    ['899999068', 1], // Ecopetrol
    ['860034313', 7], // Davivienda
  ])('calcula el dígito de verificación de %s', (base, dv) => {
    expect(digitoVerificacion(base)).toBe(dv);
  });

  it('acepta el NIT con o sin DV, con puntos y espacios', () => {
    expect(leer('800197268')).toBe('800197268-4');
    expect(leer('800197268-4')).toBe('800197268-4');
    expect(leer(' 800.197.268-4 ')).toBe('800197268-4');
    expect(leer('800 197 268-4')).toBe('800197268-4');
    expect(leer('800.197.268 4')).toBe('800197268-4');
    expect(leer('800 197 268')).toBe('800197268-4');
  });

  it('rechaza un DV que no corresponde', () => {
    expect(leer('800197268-5')).toBe('nit.digito_invalido');
  });

  it.each([
    '',
    '12345',
    '0800197268',
    '80019726A',
    '800-197-268',
    '8'.repeat(16),
    '800197268-',
    'x'.repeat(50),
  ])('rechaza el formato %j sin copiarlo en el mensaje', (texto) => {
    const r = Nit.deTexto(texto);
    expect(r.ok || r.error.codigo).toBe('nit.formato_invalido');
    expect(r.ok || r.error.mensaje.includes(texto.trim() || '§')).toBe(false);
  });

  it('se muestra legible y se compara por la base', () => {
    const r = Nit.deTexto('800197268');
    const otro = Nit.deTexto('800.197.268-4');
    if (!r.ok || !otro.ok) throw new Error('NIT');
    expect(r.valor.aTextoLegible()).toBe('800.197.268-4');
    expect(r.valor.esIgualA(otro.valor)).toBe(true);
    expect(JSON.stringify({ nit: r.valor })).toBe('{"nit":"800197268-4"}');
    expect(Object.isFrozen(r.valor)).toBe(true);
  });

  it('cualquier base válida con su propio DV se lee de vuelta igual', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[1-9]\d{5,14}$/), (base) => {
        const dv = digitoVerificacion(base);
        expect(dv).toBeGreaterThanOrEqual(0);
        expect(dv).toBeLessThanOrEqual(9);
        expect(leer(`${base}-${String(dv)}`)).toBe(`${base}-${String(dv)}`);
        expect(leer(`${base}-${String((dv + 1) % 10)}`)).toBe('nit.digito_invalido');
      }),
    );
  });

  it('acepta varios espacios antes del dígito y no se demora con una entrada larga', () => {
    const r = Nit.deTexto('900.373.913 \t 4');
    expect(r.ok && r.valor.aTexto()).toBe('900373913-4');
    const inicio = performance.now();
    expect(Nit.deTexto(`9${'\t'.repeat(100_000)}x`).ok).toBe(false);
    expect(performance.now() - inicio).toBeLessThan(1000);
  });
});
