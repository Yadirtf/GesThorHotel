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

/** La primera sin ocupar. Las de `alFinal` solo si no queda otra: hoy no se pueden usar y nadie sabe hasta cuándo. */
export function primeraLibre(
  habitaciones: readonly string[],
  ocupadas: ReadonlySet<string>,
  alFinal: ReadonlySet<string>,
): string | null {
  const libres = habitaciones.filter((id) => !ocupadas.has(id));
  return libres.find((id) => !alFinal.has(id)) ?? libres[0] ?? null;
}
