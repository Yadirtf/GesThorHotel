import { type PlanEscrito, PLAN_VACIO, type SedeEscrita } from './plan-escrito';

/** Una sede activa del hotel que va a pagar. */
export interface SedeHotel {
  readonly sedeId: string;
  readonly nombre: string;
}
/** Todas las activas: se paga por todas. null: quien arma el plan no va a pagarlo y no se le pregunta. */
export type SedesHotel = readonly SedeHotel[] | null;

/** Para empezar de cero: una fila por sede, con la sede ya puesta. */
export const planDelHotel = (hotel: SedesHotel): PlanEscrito =>
  hotel && hotel.length > 1
    ? hotel.map(({ sedeId }, clave) => ({ clave, sedeId, habitaciones: '', modulos: [] }))
    : PLAN_VACIO;

/**
 * Cada fila con su sede: suelta las que ya no están activas y, si solo queda una fila y una sede sin pareja, las une.
 * Cuando hay más de una posibilidad no adivina.
 */
export function conSedes(plan: PlanEscrito, hotel: SedesHotel): PlanEscrito {
  if (!hotel) return plan;
  const filas = plan.map((s) =>
    hotel.some((h) => h.sedeId === s.sedeId) ? s : { ...s, sedeId: null },
  );
  const [libre, ...masLibres] = hotel.filter((h) => !filas.some((s) => s.sedeId === h.sedeId));
  const [fila, ...masFilas] = filas.filter((s) => s.sedeId === null);
  if (!libre || !fila || masLibres.length > 0 || masFilas.length > 0) return filas;
  return filas.map((s) => (s === fila ? { ...s, sedeId: libre.sedeId } : s));
}

/** El plan que se muestra. `escrito` es null mientras no se haya tocado. */
export const planPara = (escrito: PlanEscrito | null, hotel: SedesHotel): PlanEscrito =>
  conSedes(escrito ?? planDelHotel(hotel), hotel);

/** Pone una sede en una fila. Si ya estaba en otra, las intercambia: nunca queda repetida. */
export function elegirSede(
  plan: PlanEscrito,
  clave: number,
  sedeId: string | null,
  hotel: SedesHotel,
): PlanEscrito {
  const antes = plan.find((s) => s.clave === clave)?.sedeId ?? null;
  const poner = (s: SedeEscrita): SedeEscrita => {
    if (s.clave === clave) return { ...s, sedeId };
    return sedeId !== null && s.sedeId === sedeId ? { ...s, sedeId: antes } : s;
  };
  return conSedes(plan.map(poner), hotel);
}

/** Cuántas sedes tiene el plan y cuántas el hotel, si no son las mismas; o que falta decir cuál es cada una. */
export type FaltaDeSedes =
  | { readonly tipo: 'elegir' }
  | { readonly tipo: 'cantidad'; readonly plan: number; readonly hotel: number };

/** Qué impide pagar por las sedes; null si están todas. */
export function faltaDeSedes(plan: PlanEscrito, hotel: SedesHotel): FaltaDeSedes | null {
  if (!hotel) return null;
  if (plan.length !== hotel.length) {
    return { tipo: 'cantidad', plan: plan.length, hotel: hotel.length };
  }
  return plan.some((s) => s.sedeId === null) ? { tipo: 'elegir' } : null;
}

/** El nombre de cada fila, si el hotel tiene varias sedes y ya se sabe cuál es cada una. */
export function nombresDeSedes(plan: PlanEscrito, hotel: SedesHotel): readonly string[] | null {
  if (!hotel || hotel.length < 2) return null;
  const nombres = plan.flatMap((s) => hotel.find((h) => h.sedeId === s.sedeId)?.nombre ?? []);
  return nombres.length === plan.length ? nombres : null;
}
