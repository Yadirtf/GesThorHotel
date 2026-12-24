import type { BloqueoConHabitaciones, TipoApartado } from '../dominio/bloqueo';
import { type Grupo, mismoResponsable, type Responsable } from '../dominio/grupo';
import type { Noches } from '../dominio/noches';

interface Pedido {
  readonly grupoId: string;
  readonly responsable: Responsable | undefined;
  readonly noches: Noches;
  readonly habitaciones: readonly TipoApartado[];
}

/** El mismo envío otra vez, aunque después lo hayan prorrogado o liberado. */
export function esElMismoBloqueo(
  { grupoId, responsable, noches, habitaciones }: Pedido,
  previo: BloqueoConHabitaciones,
  grupo: Grupo | null,
): boolean {
  if (previo.grupoId !== grupoId) return false;
  if (responsable && !(grupo && mismoResponsable(responsable, grupo))) return false;
  const total = habitaciones.reduce((t, { cuantas }) => t + cuantas, 0);
  return (
    previo.entrada === noches.entrada &&
    previo.salida === noches.salida &&
    previo.habitaciones.length === total &&
    habitaciones.every(
      ({ tipoId, cuantas }) =>
        previo.habitaciones.filter((h) => h.tipoId === tipoId).length === cuantas,
    )
  );
}
