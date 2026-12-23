import { describe, expect, it } from 'vitest';
import { MAXIMO_SEDES, type Plan, cotizarPlan } from '../src/index.js';
import { PLAN_BASE, catalogoPrueba, cotizarBase, ofertaPrueba } from './ayuda.js';

const catalogo = catalogoPrueba();

/** Arreglo con un hueco al inicio: `[, valor]`. */
const hueco = (valor: unknown): unknown[] => {
  const arreglo: unknown[] = [];
  arreglo[1] = valor;
  return arreglo;
};

/** Simula lo que llega sin tipar desde el navegador. */
const { planId } = PLAN_BASE;
const conPlan = (entrada: unknown): unknown =>
  typeof entrada === 'object' && entrada !== null && !Array.isArray(entrada)
    ? { planId, ...entrada }
    : entrada;
const cotizarSinTipo = (entrada: unknown) =>
  cotizarPlan(ofertaPrueba({ catalogo }), conPlan(entrada) as Plan);
const codigo = (entrada: unknown) => {
  const r = cotizarSinTipo(entrada);
  return r.ok ? 'ok' : r.error.codigo;
};

describe('lectura del plan sin tipar', () => {
  it.each([
    ['null', null],
    ['un texto', 'plan'],
    ['un arreglo', []],
    ['sin plan', { planId: undefined, sedes: [] }],
    ['sin sedes', {}],
    ['sedes que no son arreglo', { sedes: 'muchas' }],
    ['una sede nula', { sedes: [null] }],
    ['un hueco en las sedes', { sedes: hueco({ habitaciones: 1, modulos: [] }) }],
    ['módulos nulos', { sedes: [{ habitaciones: 1, modulos: null }] }],
    ['un módulo que no es texto', { sedes: [{ habitaciones: 1, modulos: [7] }] }],
    ['un hueco en los módulos', { sedes: [{ habitaciones: 1, modulos: hueco('spa') }] }],
    ['habitaciones como texto', { sedes: [{ habitaciones: '10', modulos: [] }] }],
    ['demasiados módulos', { sedes: [{ habitaciones: 1, modulos: Array(101).fill('spa') }] }],
    ['referencia vacía', { sedes: [{ referencia: '', habitaciones: 1, modulos: [] }] }],
    ['referencia larga', { sedes: [{ referencia: 'x'.repeat(65), habitaciones: 1, modulos: [] }] }],
    ['referencia numérica', { sedes: [{ referencia: 7, habitaciones: 1, modulos: [] }] }],
  ])('rechaza %s con formato_invalido, sin lanzar', (_caso, entrada) => {
    expect(codigo(entrada)).toBe('plan.formato_invalido');
  });

  it('corta un arreglo enorme de sedes sin recorrerlo', () => {
    const sedes = new Proxy([] as unknown[], {
      get: (objetivo, clave): unknown =>
        clave === 'length' ? 10_000_000 : (Reflect.get(objetivo, clave) as unknown),
    });
    expect(codigo({ sedes })).toBe('plan.demasiadas_sedes');
    expect(codigo({ sedes: Array(MAXIMO_SEDES + 1).fill(null) })).toBe('plan.demasiadas_sedes');
  });

  it('lee cada campo una sola vez: un getter no puede cambiar el plan entre validar y cotizar', () => {
    let lecturas = 0;
    const sede = {
      habitaciones: 10,
      get modulos() {
        lecturas += 1;
        return lecturas === 1 ? ['spa'] : ['futuro'];
      },
    };
    const r = cotizarSinTipo({ sedes: [sede] });
    expect(lecturas).toBe(1);
    expect(r.ok && r.valor.sedes[0]?.lineas.map((l) => l.modulo)).toEqual([null, 'spa']);
  });

  it('devuelve la referencia de cada sede tal como llegó, y no la inventa si no llegó', () => {
    const r = cotizarBase(catalogo, {
      sedes: [
        { referencia: 'sede-centro', habitaciones: 10, modulos: [] },
        { habitaciones: 5, modulos: [] },
      ],
    });
    const [centro, otra] = r.ok ? r.valor.sedes : [];
    expect(centro?.referencia).toBe('sede-centro');
    expect(otra && 'referencia' in otra).toBe(false);
  });
});
