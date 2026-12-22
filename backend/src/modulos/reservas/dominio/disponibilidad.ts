/** Un tipo con sus habitaciones activas. */
export interface TipoConHabitaciones {
  readonly tipoId: string;
  readonly nombre: string;
  readonly habitaciones: readonly string[];
}

export interface LibresPorTipo {
  readonly tipoId: string;
  readonly nombre: string;
  readonly libres: number;
}

/** Un tipo lleno se queda en la lista con 0: no es lo mismo que no tenerlo. */
export const libresPorTipo = (
  tipos: readonly TipoConHabitaciones[],
  ocupadas: ReadonlySet<string>,
): readonly LibresPorTipo[] =>
  tipos.map(({ tipoId, nombre, habitaciones }) => ({
    tipoId,
    nombre,
    libres: habitaciones.filter((id) => !ocupadas.has(id)).length,
  }));

export const primeraLibre = (
  habitaciones: readonly string[],
  ocupadas: ReadonlySet<string>,
): string | null => habitaciones.find((id) => !ocupadas.has(id)) ?? null;
