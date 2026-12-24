import type { Detalle } from './actividad';

/** Con un solo tipo de habitación dice cuál; con varios, cuántos. */
export function precios({ cambios }: Detalle): string {
  const tipos = [...new Set(cambios.flatMap(({ de }) => de ?? []))];
  const [primero] = tipos;
  if (!primero) return 'cambió los precios normales';
  return tipos.length === 1
    ? `cambió el precio normal de ${primero}`
    : `cambió el precio normal de ${tipos.length} tipos de habitación`;
}
