/** Un tipo con sus habitaciones activas. */
export interface TipoConHabitaciones {
  readonly tipoId: string;
  readonly nombre: string;
  /** Cuántas personas caben en cada una. */
  readonly capacidad: number;
  readonly habitaciones: readonly string[];
}

export const cuantasLibres = (
  habitaciones: readonly string[],
  ocupadas: ReadonlySet<string>,
): number => habitaciones.filter((id) => !ocupadas.has(id)).length;

export const primeraLibre = (
  habitaciones: readonly string[],
  ocupadas: ReadonlySet<string>,
): string | null => habitaciones.find((id) => !ocupadas.has(id)) ?? null;
