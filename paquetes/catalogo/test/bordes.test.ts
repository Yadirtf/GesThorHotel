import { Dinero, Porcentaje } from '@gesthor/dominio';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CATALOGO_VIGENTE,
  MAXIMO_HABITACIONES,
  MAXIMO_SEDES,
  type Plan,
  cotizarPlan,
} from '../src/index.js';
import { catalogoPrueba, pesos } from './ayuda.js';

const catalogo = catalogoPrueba();

const codigoDe = (plan: Plan): string => {
  const resultado = cotizarPlan(catalogo, plan);
  return resultado.ok ? 'ok' : resultado.error.codigo;
};

describe('bordes de la cotización', () => {
  it('el plan más grande admitido suma exacto, sin perder centavos', () => {
    const sedes = Array.from({ length: MAXIMO_SEDES }, () => ({
      habitaciones: MAXIMO_HABITACIONES,
      modulos: ['servicios', 'pos', 'bar'],
    }));
    const resultado = cotizarPlan(catalogo, { sedes });
    if (!resultado.ok) throw new Error(resultado.error.mensaje);
    // Por sede: 5.000 × 6.000 + 29.000 + 59.000 + 10.000 = 30.098.000; × 200 = 6.019.600.000
    expect(pesos(resultado.valor.subtotal)).toBe('6019600000.00');
    expect(pesos(resultado.valor.iva)).toBe('1143724000.00');
    expect(pesos(resultado.valor.total)).toBe('7163324000.00');
  });

  it('el IVA es el exacto redondeado a pesos: nunca se aleja más de medio peso', () => {
    const tasas = ['19', '5', '0.01', '8.33', '16.5'];
    fc.assert(
      fc.property(
        fc.constantFrom(...tasas),
        fc.integer({ min: 1, max: MAXIMO_HABITACIONES }),
        (texto, habitaciones) => {
          const tasa = Porcentaje.deTexto(texto);
          if (!tasa.ok) throw new Error('tasa');
          const r = cotizarPlan(catalogoPrueba({ tasaIva: tasa.valor }), {
            sedes: [{ habitaciones, modulos: [] }],
          });
          if (!r.ok) throw new Error(r.error.mensaje);
          // Exacto en diezmilésimas de centavo: subtotal (centavos) × tasa (%) / 100.
          const [entero = '0', decimales = ''] = texto.split('.');
          const escala = 10n ** BigInt(decimales.length);
          const tasaEscalada = BigInt(entero) * escala + BigInt(decimales || '0');
          const exacto = r.valor.subtotal.centavos * tasaEscalada; // ×100×escala
          const iva = r.valor.iva.centavos * 100n * escala;
          const diferencia = exacto > iva ? exacto - iva : iva - exacto;
          expect(diferencia <= 50n * 100n * escala).toBe(true);
          expect(r.valor.iva.centavos % 100n).toBe(0n);
        },
      ),
    );
  });

  it('la cotización no modifica el plan recibido y es determinista', () => {
    const plan: Plan = Object.freeze({
      sedes: Object.freeze([
        Object.freeze({ habitaciones: 30, modulos: Object.freeze(['pos', 'servicios']) }),
      ]),
    });
    const primera = cotizarPlan(catalogo, plan);
    const segunda = cotizarPlan(catalogo, plan);
    expect(primera).toEqual(segunda);
    expect(plan.sedes[0]?.modulos).toEqual(['pos', 'servicios']);
  });

  it.each([
    '__proto__',
    'constructor',
    'toString',
    'hasOwnProperty',
    'Spa',
    'spa ',
    ' spa',
    'Núcleo',
    'facturación-electrónica',
    'servicios\u0000',
    'ñ'.repeat(10_000),
    '',
  ])('rechaza el código %j como desconocido, sin reflejarlo', (codigo) => {
    const resultado = cotizarPlan(catalogo, { sedes: [{ habitaciones: 5, modulos: [codigo] }] });
    expect(resultado.ok || resultado.error.codigo).toBe('plan.modulo_desconocido');
    expect(resultado.ok || resultado.error.mensaje.length < 200).toBe(true);
  });

  it.each([1, 16, 17, MAXIMO_HABITACIONES])('acepta %s habitaciones', (habitaciones) => {
    expect(codigoDe({ sedes: [{ habitaciones, modulos: [] }] })).toBe('ok');
  });

  it('una habitación como texto o bigint no pasa la validación', () => {
    const rara = (habitaciones: unknown): Plan => ({
      sedes: [{ habitaciones: habitaciones as number, modulos: [] }],
    });
    expect(codigoDe(rara('10'))).toBe('plan.formato_invalido');
    expect(codigoDe(rara(10n))).toBe('plan.formato_invalido');
    expect(codigoDe(rara(Number.MAX_SAFE_INTEGER + 1))).toBe('plan.habitaciones_invalidas');
  });

  it('el mismo módulo repetido en sedes distintas se cobra en cada sede', () => {
    const r = cotizarPlan(catalogo, {
      sedes: [
        { habitaciones: 1, modulos: ['spa'] },
        { habitaciones: 1, modulos: ['spa'] },
      ],
    });
    expect(r.ok && pesos(r.valor.subtotal)).toBe(pesos(Dinero.dePesos(2n * (99_000n + 25_000n))));
  });
});

describe('catálogo vigente: precio y dependencias declarados por módulo', () => {
  it('cada módulo declara precio en pesos enteros positivos y una lista de dependencias', () => {
    for (const modulo of CATALOGO_VIGENTE.modulos) {
      expect(Array.isArray(modulo.dependencias)).toBe(true);
      const montos =
        modulo.precio.forma === 'fijo'
          ? [modulo.precio.porSede]
          : [modulo.precio.porHabitacion, modulo.precio.minimoPorSede];
      for (const monto of montos) {
        expect(monto.centavos > 0n && monto.centavos % 100n === 0n).toBe(true);
      }
    }
  });

  it('ningún módulo próximo se puede contratar, ni siquiera con sus dependencias', () => {
    const proximos = CATALOGO_VIGENTE.modulos.filter((m) => m.estado === 'proximamente');
    expect(proximos.length).toBeGreaterThan(0);
    for (const modulo of proximos) {
      const deps = CATALOGO_VIGENTE.dependenciasDe(modulo.codigo).map((m) => m.codigo);
      const r = cotizarPlan(CATALOGO_VIGENTE, {
        sedes: [{ habitaciones: 10, modulos: [...deps, modulo.codigo] }],
      });
      expect(r.ok || r.error.codigo).toBe('plan.modulo_no_disponible');
    }
  });

  it('en el vigente, todo módulo con dependencias las tiene declaradas en el mismo catálogo', () => {
    for (const modulo of CATALOGO_VIGENTE.modulos) {
      for (const codigo of modulo.dependencias) {
        expect(CATALOGO_VIGENTE.buscar(codigo)?.tipo).toBe('opcional');
      }
    }
  });
});
