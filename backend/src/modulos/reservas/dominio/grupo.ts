/** Un envío: para más, se agregan después. */
export const MAXIMO_POR_ENVIO = 20;
/** Reservas en pie en un grupo. */
export const MAXIMO_POR_GRUPO = 100;

/** Quién responde por el grupo: una persona o una empresa, nunca las dos (#246). */
export interface Responsable {
  /** Un huésped. */
  readonly responsableId: string | null;
  /** Una empresa o agencia. Las dos en null: la persona no autorizó el uso de sus datos. */
  readonly companiaId: string | null;
}

export const mismoResponsable = (a: Responsable, b: Responsable): boolean =>
  a.responsableId === b.responsableId && a.companiaId === b.companiaId;

/** Varias reservas, una por habitación, con un responsable (#93, ADR-0027). */
export interface Grupo extends Responsable {
  readonly grupoId: string;
  /** El que se dice si no hay nombre que mostrar: consecutivo por sede, desde 1. */
  readonly numero: number;
}

/** Una de las habitaciones que se piden juntas. */
export interface HabitacionPedida {
  readonly reservaId: string;
  readonly tipoId: string;
  readonly personas: number;
}

/** Cuántas se piden de cada tipo. */
export function cuantasPorTipo(
  habitaciones: readonly Pick<HabitacionPedida, 'tipoId'>[],
): ReadonlyMap<string, number> {
  const cuantas = new Map<string, number>();
  for (const { tipoId } of habitaciones) cuantas.set(tipoId, (cuantas.get(tipoId) ?? 0) + 1);
  return cuantas;
}
