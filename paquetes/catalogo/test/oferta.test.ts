import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  type Oferta,
  type OfertaEscrita,
  cotizarPlan,
  escribirOferta,
  faltaParaPublicar,
  leerOferta,
  masBaratoPorPartes,
} from '../src/index.js';
import { PLAN_BASE, PLAN_POS, catalogoPrueba, ofertaPrueba, pesos } from './ayuda.js';

const catalogo = catalogoPrueba();
const oferta = ofertaPrueba({ catalogo });
const escrita = escribirOferta(oferta);
const [base, pos] = escrita.planes as [OfertaEscrita['planes'][0], OfertaEscrita['planes'][0]];

const problemas = (entrada: unknown) => {
  const r = leerOferta(catalogo, entrada);
  return r.ok ? [] : r.error.map((p) => p.campo);
};
const conPlan = (cambios: object) => problemas({ ...escrita, planes: [{ ...base, ...cambios }] });
const conSuelto = (cambios: object) =>
  problemas({ ...escrita, sueltos: [{ modulo: 'spa', precio: '25000.00', ...cambios }] });

describe('leer y escribir la oferta', () => {
  it('va y vuelve igual, también pasando por JSON', () => {
    const leida = leerOferta(catalogo, JSON.parse(JSON.stringify(escrita)));
    expect(leida.ok && escribirOferta(leida.valor)).toEqual(escrita);
    expect(base.precioHabitacion).toBe('6000.00');
  });

  it('una oferta vacía es un borrador válido', () => {
    expect(problemas({ planes: [], sueltos: [] })).toEqual([]);
  });

  it.each([null, 'x', [], {}, { planes: 1, sueltos: [] }, { planes: [] }])(
    '%j no es una oferta',
    (entrada) => {
      expect(problemas(entrada)).toEqual(['oferta']);
    },
  );

  it('ordena los módulos como el catálogo y limpia los espacios', () => {
    const r = leerOferta(catalogo, {
      planes: [{ ...pos, nombre: '  Con   bar ', modulos: ['pos', 'servicios'] }],
      sueltos: [],
    });
    expect(r.ok && r.valor.planes[0]).toMatchObject({
      nombre: 'Con bar',
      modulos: ['servicios', 'pos'],
    });
  });

  it.each([
    ['planId', 'x'],
    ['planId', 7],
    ['recomendado', 'si'],
    ['nombre', 'A'],
    ['nombre', 'x'.repeat(31)],
    ['nombre', 'x'.repeat(100_000)],
    ['nombre', 'Plan\u202Eodot'],
    ['nombre', null],
    ['frase', ''],
    ['frase', 'x'.repeat(91)],
    ['precioHabitacion', '999.00'],
    ['precioHabitacion', '100001.00'],
    ['precioHabitacion', '6000.50'],
    ['precioHabitacion', '-6000'],
    ['precioHabitacion', '1e4'],
    ['precioHabitacion', 6000],
    ['precioHabitacion', '9'.repeat(30)],
    ['minimoSede', '5999.00'],
    ['minimoSede', '5000001.00'],
    ['minimoSede', ''],
    ['modulos', 'spa'],
    ['modulos', ['spa', 'spa']],
    ['modulos', ['nucleo']],
    ['modulos', ['inventado']],
    ['modulos', [7]],
    ['modulos', ['pos']],
    ['modulos', Array(50).fill('spa')],
  ])('rechaza %s = %j y dice en qué campo', (campo, valor) => {
    expect(conPlan({ [campo]: valor })).toEqual([`planes.0.${campo}`]);
  });

  it('acepta justo los topes', () => {
    expect(conPlan({ precioHabitacion: '1000', minimoSede: '1000' })).toEqual([]);
    expect(conPlan({ precioHabitacion: '100000', minimoSede: '5000000' })).toEqual([]);
    expect(conPlan({ nombre: 'x'.repeat(30), frase: 'x'.repeat(90) })).toEqual([]);
  });

  it('un plan que no es objeto o que está vacío dice todo lo que falta', () => {
    expect(problemas({ planes: [null], sueltos: [] })).toHaveLength(7);
    expect(problemas({ planes: [], sueltos: [null] })).toEqual([
      'sueltos.0.modulo',
      'sueltos.0.precio',
    ]);
  });

  it('nombres, ids y recomendado no se repiten; las tildes y mayúsculas no distinguen', () => {
    const otro = { ...pos, nombre: 'esénCial', planId: base.planId, recomendado: true };
    expect(problemas({ ...escrita, planes: [base, otro] })).toEqual([
      'planes.1.planId',
      'planes.1.nombre',
      'planes.1.recomendado',
    ]);
  });

  it('acota cuántos planes y módulos, sin recorrerlos', () => {
    expect(problemas({ ...escrita, planes: Array(7).fill(null) })).toEqual(['planes']);
    expect(problemas({ ...escrita, sueltos: Array(8).fill(null) })).toEqual(['sueltos']);
  });

  it('un módulo suelto es opcional, con precio y una sola vez', () => {
    expect(conSuelto({ modulo: 'nucleo' })).toEqual(['sueltos.0.modulo']);
    expect(conSuelto({ precio: '0' })).toEqual(['sueltos.0.precio']);
    const [uno] = escrita.sueltos;
    expect(problemas({ ...escrita, sueltos: [uno, uno] })).toEqual(['sueltos.1.modulo']);
  });

  it('el mensaje nunca copia lo que llegó', () => {
    const r = leerOferta(catalogo, {
      planes: [{ ...base, nombre: '<script>\u0000', modulos: ['<script>'] }],
      sueltos: [{ modulo: '<script>', precio: '<script>' }],
    });
    expect(r.ok || JSON.stringify(r.error)).not.toContain('script');
  });
});

describe('cotizar con un plan de la oferta', () => {
  const cotizar = (
    planId: string,
    modulos: readonly string[],
    de: Oferta = oferta,
    opciones?: { conLoQueViene: boolean },
  ) => {
    const r = cotizarPlan(de, { planId, sedes: [{ habitaciones: 20, modulos }] }, opciones);
    return r.ok ? pesos(r.valor.subtotal) : r.error.codigo;
  };

  it('lo incluido no se cobra aparte y cubre las dependencias', () => {
    expect(cotizar(PLAN_POS.planId, [])).toBe('180000.00');
    expect(cotizar(PLAN_POS.planId, ['bar'])).toBe('190000.00');
    expect(cotizar(PLAN_POS.planId, ['pos'])).toBe('plan.modulo_incluido');
  });

  it('no cotiza un plan que ya no se ofrece ni un módulo sin precio', () => {
    expect(cotizar('nada', [])).toBe('plan.no_se_ofrece');
    expect(cotizar(PLAN_BASE.planId, ['spa'], { ...oferta, sueltos: [] })).toBe(
      'plan.modulo_no_se_vende_aparte',
    );
  });

  it('lo que viene en camino solo se cotiza si se pide, para mostrarlo', () => {
    const futuro = { ...PLAN_POS, modulos: ['futuro'] };
    const conFuturo = { ...oferta, planes: [PLAN_BASE, futuro] };
    expect(cotizar(futuro.planId, [], conFuturo)).toBe('plan.modulo_no_disponible');
    expect(cotizar(futuro.planId, [], conFuturo, { conLoQueViene: true })).toBe('180000.00');
    expect(cotizar(PLAN_BASE.planId, ['futuro'], oferta, { conLoQueViene: true })).toBe(
      '170000.00',
    );
  });
});

describe('antes de publicar', () => {
  const futuro = { ...PLAN_POS, modulos: ['futuro'], recomendado: true };
  it.each([
    ['sin planes', [], 'sin-planes'],
    ['solo planes en camino', [futuro], 'ninguno-disponible'],
    [
      'recomendar uno en camino',
      [{ ...PLAN_BASE, recomendado: false }, futuro],
      'recomendado-en-camino',
    ],
    ['uno disponible y otro en camino', [PLAN_BASE, { ...futuro, recomendado: false }], null],
    ['ninguno recomendado', [{ ...PLAN_BASE, recomendado: false }], null],
  ])('%s', (_caso, planes, falta) => {
    expect(faltaParaPublicar({ ...oferta, planes })).toBe(falta);
  });

  it('avisa desde cuántas habitaciones conviene más armarlo por partes', () => {
    // Con bar: 9.000 por habitación. Por partes: 6.000 por habitación + 88.000 fijos → igual en 29,3.
    expect(masBaratoPorPartes(oferta, PLAN_POS)).toEqual({ desde: 30, plan: 'Esencial' });
    expect(masBaratoPorPartes(oferta, PLAN_BASE)).toBeNull();
    expect(masBaratoPorPartes({ ...oferta, sueltos: [] }, PLAN_POS)).toBeNull();
  });

  it('si siempre conviene, lo dice desde la primera; entre varios, el que conviene antes', () => {
    const caro = {
      ...PLAN_POS,
      precioHabitacion: Dinero.dePesos(100_000n),
      minimoSede: Dinero.dePesos(900_000n),
    };
    const medio = {
      ...PLAN_BASE,
      planId: 'x',
      nombre: 'Medio',
      precioHabitacion: Dinero.dePesos(8_900n),
    };
    expect(masBaratoPorPartes({ ...oferta, planes: [medio, PLAN_BASE, caro] }, caro)?.desde).toBe(
      1,
    );
    expect(
      masBaratoPorPartes({ ...oferta, planes: [medio, PLAN_BASE, PLAN_POS] }, PLAN_POS),
    ).toEqual({
      desde: 30,
      plan: 'Esencial',
    });
  });
});
