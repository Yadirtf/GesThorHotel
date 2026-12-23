import type { Oferta } from '@gesthor/catalogo';

/** Lo que se vende hoy, listo para cotizar. null si no hay nada publicado o lo publicado ya no se puede leer. */
export interface Venta {
  vigente(): Promise<{ readonly numero: number; readonly oferta: Oferta } | null>;
}
export const VENTA = Symbol('Venta');
