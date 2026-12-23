import type { Fecha } from '@gesthor/dominio';
import type { HuespedConocido } from './puertos/nombres';

interface EstadiaDelHuesped {
  readonly huespedId: string | null;
  readonly salida: Fecha;
  readonly cancelada: boolean;
}

/** Sin su permiso, el nombre solo se usa para cumplirle la estadía (ADR-0017 punto 6). null: no se muestra. */
export function nombreVisible(
  huespedes: ReadonlyMap<string, HuespedConocido>,
  { huespedId, salida, cancelada }: EstadiaDelHuesped,
  hoy: Fecha,
): string | null {
  const huesped = huespedId === null ? undefined : huespedes.get(huespedId);
  return huesped && (huesped.autoriza || (salida >= hoy && !cancelada)) ? huesped.nombre : null;
}
