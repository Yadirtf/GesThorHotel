import { Dinero, Porcentaje, porcentajeDePuntos } from '@gesthor/dominio';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Plan, agregarModulo, cotizarPlan } from '../src/index.js';
import { catalogoPrueba, pesos } from './ayuda.js';

const catalogo = catalogoPrueba();

const cotizar = (plan: Plan) => {
  const resultado = cotizarPlan(catalogo, plan);
  if (!resultado.ok) throw new Error(resultado.error.mensaje);
  return resultado.valor;
};

describe('cotizarPlan', () => {
  it('cobra el mínimo del núcleo a un hotel pequeño, sin opcionales', () => {
    const cotizacion = cotizar({ sedes: [{ habitaciones: 10, modulos: [] }] });
    const [sede] = cotizacion.sedes;
    expect(sede?.lineas).toEqual([
      expect.objectContaining({ modulo: 'nucleo', base: 'minimo-por-sede' }),
    ]);
    expect(pesos(cotizacion.subtotal)).toBe('99000.00');
    expect(pesos(cotizacion.iva)).toBe('18810.00');
    expect(pesos(cotizacion.total)).toBe('117810.00');
    expect(cotizacion).toMatchObject({
      version: '2026-12-14',
      provisional: true,
      ivaConfirmado: false,
    });
  });

  it('cobra por habitación cuando supera el mínimo, justo en el umbral y por encima', () => {
    const subtotal = (habitaciones: number) =>
      pesos(cotizar({ sedes: [{ habitaciones, modulos: [] }] }).subtotal);
    expect(subtotal(16)).toBe('99000.00');
    expect(subtotal(17)).toBe('102000.00');
    expect(subtotal(40)).toBe('240000.00');
  });

  it('suma los opcionales por sede, en el orden del catálogo, y el IVA sobre el total', () => {
    const cotizacion = cotizar({
      sedes: [
        { habitaciones: 40, modulos: ['spa', 'lavanderia', 'servicios'] },
        { habitaciones: 8, modulos: ['servicios', 'pos'] },
      ],
    });
    const [primera, segunda] = cotizacion.sedes;
    expect(primera?.lineas.map((l) => l.modulo)).toEqual([
      'nucleo',
      'servicios',
      'lavanderia',
      'spa',
    ]);
    expect(primera && pesos(primera.subtotal)).toBe('313000.00');
    expect(segunda && pesos(segunda.subtotal)).toBe('187000.00');
    expect(segunda?.numero).toBe(2);
    expect(pesos(cotizacion.subtotal)).toBe('500000.00');
    expect(pesos(cotizacion.iva)).toBe('95000.00');
    expect(pesos(cotizacion.total)).toBe('595000.00');
  });

  it('redondea el IVA a pesos con redondeo comercial (mitad hacia arriba)', () => {
    const tasa = Porcentaje.deTexto('0.05');
    if (!tasa.ok) throw new Error('tasa');
    const conTasa = catalogoPrueba({ tasaIva: tasa.valor });
    // 99.000 × 0,05 % = 49,50 → 50; 102.000 × 0,05 % = 51,00 → 51
    const iva = (habitaciones: number) => {
      const r = cotizarPlan(conTasa, { sedes: [{ habitaciones, modulos: [] }] });
      return r.ok && pesos(r.valor.iva);
    };
    expect(iva(10)).toBe('50.00');
    expect(iva(17)).toBe('51.00');
  });

  it('con IVA en cero el total es el subtotal', () => {
    const exento = catalogoPrueba({ tasaIva: porcentajeDePuntos(0n) });
    const resultado = cotizarPlan(exento, { sedes: [{ habitaciones: 30, modulos: ['spa'] }] });
    expect(resultado.ok && pesos(resultado.valor.total)).toBe('205000.00');
  });

  it('no da precio para un plan inválido', () => {
    const resultado = cotizarPlan(catalogo, { sedes: [] });
    expect(resultado.ok || resultado.error.codigo).toBe('plan.sin_sedes');
  });

  describe('propiedades', () => {
    const opcionales = ['servicios', 'lavanderia', 'pos', 'bar', 'spa'];
    const sede = fc.record({
      habitaciones: fc.integer({ min: 1, max: 5000 }),
      modulos: fc
        .subarray(opcionales)
        .map((elegidos) =>
          elegidos.reduce<readonly string[]>((sel, c) => agregarModulo(catalogo, sel, c), []),
        ),
    });
    const plan = fc.record({ sedes: fc.array(sede, { minLength: 1, maxLength: 20 }) });

    it('total = subtotal + IVA, subtotal = suma de sedes y de líneas, todo en pesos enteros', () => {
      fc.assert(
        fc.property(plan, (p) => {
          const c = cotizar(p);
          const sumaSedes = c.sedes.reduce((t, s) => t.sumar(s.subtotal), Dinero.cero());
          expect(c.subtotal.esIgualA(sumaSedes)).toBe(true);
          for (const s of c.sedes) {
            const sumaLineas = s.lineas.reduce((t, l) => t.sumar(l.precio), Dinero.cero());
            expect(s.subtotal.esIgualA(sumaLineas)).toBe(true);
            expect(s.lineas[0]?.modulo).toBe('nucleo');
          }
          expect(c.total.esIgualA(c.subtotal.sumar(c.iva))).toBe(true);
          expect(c.total.centavos % 100n).toBe(0n);
        }),
      );
    });

    it('ninguna sede paga menos que el mínimo del núcleo y más habitaciones nunca bajan el precio', () => {
      fc.assert(
        fc.property(sede, fc.integer({ min: 0, max: 100 }), (s, extra) => {
          const base = cotizar({ sedes: [s] }).subtotal;
          const mayor = cotizar({
            sedes: [{ ...s, habitaciones: Math.min(5000, s.habitaciones + extra) }],
          }).subtotal;
          expect(base.esMenorQue(Dinero.dePesos(99_000n))).toBe(false);
          expect(mayor.esMenorQue(base)).toBe(false);
        }),
      );
    });
  });
});
