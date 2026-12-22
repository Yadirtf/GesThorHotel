/**
 * Cierre por falta de uso en un dispositivo compartido (#203, ADR-0012): 15 minutos sin tocar, escribir ni
 * desplazarse terminan la sesión, con un aviso en el último minuto. La API hace lo mismo por su lado.
 */
export const LIMITE_SIN_USO_MS = 15 * 60_000;
const AVISO_MS = 60_000;
/** Cada cuánto, si hubo uso, se le cuenta a la API: se puede leer o escribir mucho rato sin pedirle nada. */
export const CONTAR_USO_CADA_MS = 60_000;

export type FaseUso =
  | { readonly tipo: 'en-uso' }
  | { readonly tipo: 'por-cerrar'; readonly segundos: number }
  | { readonly tipo: 'agotada' };

export function faseDeUso(ultimoUso: number, ahora: number): FaseUso {
  const resta = LIMITE_SIN_USO_MS - (ahora - ultimoUso);
  if (resta <= 0) return { tipo: 'agotada' };
  if (resta > AVISO_MS) return { tipo: 'en-uso' };
  return { tipo: 'por-cerrar', segundos: Math.ceil(resta / 1000) };
}
