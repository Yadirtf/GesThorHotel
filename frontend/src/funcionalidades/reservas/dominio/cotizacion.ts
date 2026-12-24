import type { Dinero } from '@gesthor/dominio';

import type { PlanOfrecido } from './planes';
import type { Cotizacion, TipoCotizado } from './reserva';

/** Uno que se puede vender ya: libre, donde caben y con precio. */
export type TipoOfrecible = TipoCotizado & { readonly total: Dinero };

const seOfrece = (tipo: TipoCotizado): tipo is TipoOfrecible =>
  tipo.libres > 0 && tipo.problema === null && tipo.total !== null;

/** Lo que se puede ofrecer, del más barato al más caro. Con menos noches que las mínimas, nada. */
export const ofrecibles = ({ tipos, estanciaMinima }: Cotizacion): readonly TipoOfrecible[] =>
  estanciaMinima === null
    ? tipos.filter(seOfrece).toSorted((a, b) => a.total.compararCon(b.total))
    : [];

export const noOfrecibles = ({ tipos }: Cotizacion): readonly TipoCotizado[] =>
  tipos.filter((tipo) => !seOfrece(tipo));

/** Con uno solo no hay nada que elegir. */
export const elegir = (
  tipos: readonly TipoOfrecible[],
  tipoId: string | null,
): TipoOfrecible | null =>
  tipos.find((t) => t.tipoId === tipoId) ?? (tipos.length === 1 ? (tipos[0] ?? null) : null);

/** La misma habitación, o la suma de varias, con lo que vale en ese plan; null: el plan ya no se ofrece. */
export function conPlan<T extends Pick<TipoOfrecible, 'total' | 'planes'>>(
  tipo: T,
  plan: Pick<PlanOfrecido, 'planId'> | null,
): T | null {
  if (!plan) return tipo;
  const suyo = tipo.planes.find(({ planId }) => planId === plan.planId);
  return suyo ? { ...tipo, total: suyo.total } : null;
}

/** El plan elegido, si lo archivaron mientras se hablaba. */
export const planPerdido = (
  { planes }: Cotizacion,
  plan: PlanOfrecido | null,
): PlanOfrecido | null =>
  plan && !planes.some(({ planId }) => planId === plan.planId) ? plan : null;

export type PorQueNoHay =
  'sin-habitaciones' | 'llenas' | 'sin-precio' | 'no-caben' | 'estancia-minima';

/** Si no se puede ofrecer nada, qué le falta: cada caso se resuelve distinto. */
export function porQueNoHay(cotizacion: Cotizacion): PorQueNoHay {
  const { tipos, estanciaMinima } = cotizacion;
  if (tipos.length === 0) return 'sin-habitaciones';
  // Solo si con más noches habría qué ofrecer.
  if (estanciaMinima !== null && tipos.some(seOfrece)) return 'estancia-minima';
  const libres = tipos.filter(({ libres: cuantas }) => cuantas > 0);
  if (libres.length === 0) return 'llenas';
  return libres.some(({ problema }) => problema === 'sin-precio') ? 'sin-precio' : 'no-caben';
}
