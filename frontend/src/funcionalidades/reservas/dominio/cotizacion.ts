import type { Dinero } from '@gesthor/dominio';

import type { Cotizacion, TipoCotizado } from './reserva';

/** Uno que se puede vender ya: libre, donde caben y con precio. */
export type TipoOfrecible = TipoCotizado & { readonly total: Dinero };

const seOfrece = (tipo: TipoCotizado): tipo is TipoOfrecible =>
  tipo.libres > 0 && tipo.problema === null && tipo.total !== null;

/** Lo que se puede ofrecer, del más barato al más caro. */
export const ofrecibles = ({ tipos }: Cotizacion): readonly TipoOfrecible[] =>
  tipos.filter(seOfrece).toSorted((a, b) => a.total.compararCon(b.total));

export const noOfrecibles = ({ tipos }: Cotizacion): readonly TipoCotizado[] =>
  tipos.filter((tipo) => !seOfrece(tipo));

/** Con uno solo no hay nada que elegir. */
export const elegir = (
  tipos: readonly TipoOfrecible[],
  tipoId: string | null,
): TipoOfrecible | null =>
  tipos.find((t) => t.tipoId === tipoId) ?? (tipos.length === 1 ? (tipos[0] ?? null) : null);

export type PorQueNoHay = 'sin-habitaciones' | 'llenas' | 'sin-precio' | 'no-caben';

/** Si no se puede ofrecer nada, qué le falta: cada caso se resuelve distinto. */
export function porQueNoHay(cotizacion: Cotizacion): PorQueNoHay {
  const { tipos } = cotizacion;
  if (tipos.length === 0) return 'sin-habitaciones';
  const libres = tipos.filter(({ libres: cuantas }) => cuantas > 0);
  if (libres.length === 0) return 'llenas';
  return libres.some(({ problema }) => problema === 'sin-precio') ? 'sin-precio' : 'no-caben';
}
