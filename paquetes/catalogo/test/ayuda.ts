import { Dinero, porcentajeDePuntos } from '@gesthor/dominio';
import { type Catalogo, type DefinicionCatalogo, catalogoOFallar } from '../src/catalogo.js';
import { type Modulo, type Oferta, type Plan, type PlanOferta, cotizarPlan } from '../src/index.js';

export const nucleo: Modulo = {
  codigo: 'nucleo',
  nombre: 'Núcleo',
  descripcion: 'Base',
  tipo: 'nucleo',
  estado: 'disponible',
  epica: 9,
  dependencias: [],
};

export const opcional = (
  codigo: string,
  dependencias: readonly string[] = [],
  estado: Modulo['estado'] = 'disponible',
): Modulo => ({
  codigo,
  nombre: `Módulo ${codigo}`,
  descripcion: 'Prueba',
  tipo: 'opcional',
  estado,
  epica: 21,
  dependencias,
});

/** servicios ← lavanderia; servicios ← pos ← bar (cadena de dos niveles); spa sin dependencias. */
export const MODULOS_PRUEBA: readonly Modulo[] = [
  nucleo,
  opcional('servicios'),
  opcional('lavanderia', ['servicios']),
  opcional('pos', ['servicios']),
  opcional('bar', ['pos']),
  opcional('spa'),
  opcional('futuro', [], 'proximamente'),
];

export const definicion = (cambios: Partial<DefinicionCatalogo> = {}): DefinicionCatalogo => ({
  version: '2026-12-14',
  ivaConfirmado: false,
  tasaIva: porcentajeDePuntos(19n),
  diasMaximosPrueba: 30,
  modulos: MODULOS_PRUEBA,
  ...cambios,
});

export const catalogoPrueba = (cambios: Partial<DefinicionCatalogo> = {}): Catalogo =>
  catalogoOFallar(definicion(cambios));

export const pesos = (monto: Dinero): string => monto.aTexto();

export const PLAN_BASE: PlanOferta = {
  planId: '11111111-1111-4111-8111-111111111111',
  nombre: 'Esencial',
  frase: 'Lo de siempre',
  precioHabitacion: Dinero.dePesos(6_000n),
  minimoSede: Dinero.dePesos(99_000n),
  modulos: [],
  recomendado: true,
};
export const PLAN_POS: PlanOferta = {
  planId: '22222222-2222-4222-8222-222222222222',
  nombre: 'Con bar',
  frase: 'Trae el punto de venta',
  precioHabitacion: Dinero.dePesos(9_000n),
  minimoSede: Dinero.dePesos(150_000n),
  modulos: ['servicios', 'pos'],
  recomendado: false,
};
const SUELTOS = [
  ['servicios', 29_000n],
  ['lavanderia', 19_000n],
  ['pos', 59_000n],
  ['bar', 10_000n],
  ['spa', 25_000n],
  ['futuro', 50_000n],
] as const;

export const ofertaPrueba = (cambios: Partial<Oferta> = {}): Oferta => ({
  catalogo: catalogoPrueba(),
  planes: [PLAN_BASE, PLAN_POS],
  sueltos: SUELTOS.map(([modulo, precio]) => ({ modulo, precio: Dinero.dePesos(precio) })),
  ...cambios,
});

export type Sedes = Pick<Plan, 'sedes'>;
/** Cotiza con el plan básico de la oferta de prueba: lo que cambia son las sedes. */
export const cotizarBase = (catalogo: Catalogo, { sedes }: Sedes) =>
  cotizarPlan(ofertaPrueba({ catalogo }), { planId: PLAN_BASE.planId, sedes });
