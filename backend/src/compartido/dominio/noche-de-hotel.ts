import { type Fecha, fechaEn, horaEn, sumarDias } from '@gesthor/dominio';
import { ZONA_HOTEL } from './zona-hotel';

/** Lo que pasa antes de esta hora es de la noche anterior: llegar de madrugada, o marcar una habitación (#89, #98). */
export const TERMINA_LA_NOCHE = '05:00';

/** La noche en curso: a las 2 a. m. todavía es la de ayer. */
export function nocheDe(instante: Date): Fecha {
  const dia = fechaEn(instante, ZONA_HOTEL);
  return horaEn(instante, ZONA_HOTEL) < TERMINA_LA_NOCHE ? sumarDias(dia, -1) : dia;
}

/** El instante desde el que cuenta esa noche. Colombia no cambia de hora en todo el año. */
export const empiezaElDia = (noche: Fecha): Date =>
  new Date(`${noche}T${TERMINA_LA_NOCHE}:00.000-05:00`);
