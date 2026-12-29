import type { Fecha } from '@gesthor/dominio';
import type { Noches } from '../dominio/noches';
import type { HabitacionDelCalendario, PlanoDeLaSede } from './puertos/calendario';
import type { LecturaParaPreparar } from './puertos/llegadas';

/** En uso, libres esas noches y donde caben todos. No dice si están limpias. */
export async function dondeCaben(
  lectura: LecturaParaPreparar,
  { tipos, habitaciones }: PlanoDeLaSede,
  estadia: Noches & { readonly personas: number },
  hoy: Fecha,
): Promise<readonly HabitacionDelCalendario[]> {
  const ocupadas = await lectura.ocupadas(estadia, hoy);
  const caben = new Set(tipos.filter((t) => t.capacidad >= estadia.personas).map((t) => t.tipoId));
  return habitaciones.filter(
    (h) => h.estado !== null && caben.has(h.tipoId) && !ocupadas.has(h.habitacionId),
  );
}
