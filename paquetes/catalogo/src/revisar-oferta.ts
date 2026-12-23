import { cotizarPlan } from './cotizar.js';
import { type CodigoModulo } from './modulo.js';
import { type Oferta, type PlanOferta, enCamino } from './oferta.js';

export type FaltaParaPublicar = 'sin-planes' | 'ninguno-disponible' | 'recomendado-en-camino';

/** Por qué este borrador todavía no se puede publicar, o null si está listo. */
export function faltaParaPublicar({ catalogo, planes }: Oferta): FaltaParaPublicar | null {
  if (planes.length === 0) return 'sin-planes';
  const listo = (plan: PlanOferta): boolean => enCamino(catalogo, plan.modulos).length === 0;
  if (!planes.some(listo)) return 'ninguno-disponible';
  return planes.some((p) => p.recomendado && !listo(p)) ? 'recomendado-en-camino' : null;
}

export interface MasBarato {
  /** Desde cuántas habitaciones, en una sede. */
  readonly desde: number;
  readonly plan: string;
}

const HASTA = 500;

/**
 * Desde cuántas habitaciones sale más barato otro plan con los módulos sumados aparte: el plan cobra por habitación y
 * el módulo suelto es fijo, así que en un hotel grande las piezas pueden costar menos que el paquete. null si nunca.
 */
export function masBaratoPorPartes(oferta: Oferta, plan: PlanOferta): MasBarato | null {
  const rivales = oferta.planes.flatMap((otro) => {
    const aparte = plan.modulos.filter((m) => !otro.modulos.includes(m));
    const seVenden = aparte.every((m) => oferta.sueltos.some((s) => s.modulo === m));
    return otro.planId === plan.planId || !seVenden ? [] : [{ otro, aparte }];
  });
  const candidatos = rivales.flatMap(({ otro, aparte }): MasBarato[] => {
    const masBarato = (habitaciones: number): boolean =>
      costo(oferta, otro, habitaciones, aparte) < costo(oferta, plan, habitaciones, []);
    if (!masBarato(HASTA)) return [];
    let desde = HASTA;
    while (desde > 1 && masBarato(desde - 1)) desde -= 1;
    return [{ desde, plan: otro.nombre }];
  });
  return candidatos.sort((a, b) => a.desde - b.desde)[0] ?? null;
}

function costo(
  oferta: Oferta,
  { planId }: PlanOferta,
  habitaciones: number,
  modulos: readonly CodigoModulo[],
): bigint {
  const plan = { planId, sedes: [{ habitaciones, modulos }] };
  const cotizacion = cotizarPlan(oferta, plan, { conLoQueViene: true });
  /* v8 ignore next -- solo se llama con planes y módulos de la misma oferta */
  if (!cotizacion.ok) throw new Error(cotizacion.error.mensaje);
  return cotizacion.valor.subtotal.centavos;
}
