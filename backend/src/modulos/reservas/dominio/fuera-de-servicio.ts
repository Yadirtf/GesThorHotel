import { type Fecha, sumarDias } from '@gesthor/dominio';
import type { Noches } from './noches';

/**
 * Las noches que no se venden de una habitación fuera de servicio (#81, ADR-0018): la de hoy, y la de ayer para quien
 * llega pasada la medianoche. Desde mañana se sigue vendiendo: el estado no dice hasta cuándo.
 */
export const nochesSinServicio = (hoy: Fecha): Noches => ({
  entrada: sumarDias(hoy, -1),
  salida: sumarDias(hoy, 1),
});

export function tocaSinServicio({ entrada, salida }: Noches, hoy: Fecha): boolean {
  const cerradas = nochesSinServicio(hoy);
  return entrada < cerradas.salida && salida > cerradas.entrada;
}
