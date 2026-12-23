import { esBuscable } from './validar-huesped';

/** Las mismas reglas de la API: alguna palabra de tres letras, doce palabras como mucho y ningún número. */
function esNombre(texto: string): boolean {
  const palabras = texto.normalize('NFC').match(/[\p{L}\p{M}]+/gu) ?? [];
  return palabras.length <= 12 && palabras.some((p) => (p.match(/\p{L}/gu) ?? []).length >= 3);
}

/** Cómo buscar a alguien con lo que se escribió; null si todavía no alcanza. */
export function queSeBusca(texto: string): 'nombre' | 'numero' | null {
  if (!/\p{N}/u.test(texto)) return esNombre(texto) ? 'nombre' : null;
  // Más corto es el número de una reserva o de una habitación.
  return texto.replace(/[^\p{L}\p{N}]/gu, '').length > 5 && esBuscable(texto) ? 'numero' : null;
}
