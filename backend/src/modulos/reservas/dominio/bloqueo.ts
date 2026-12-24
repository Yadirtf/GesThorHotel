import { diasEntre, exito, fallo, type Fecha, leerFecha, type Resultado } from '@gesthor/dominio';
import { type ErrorReserva, errorReserva } from './errores-reserva';
import type { Noches } from './noches';

export const MAXIMO_POR_BLOQUEO = 50;
export const MAXIMO_NOCHES_APARTADAS = 31;
export const MAXIMO_BLOQUEOS_POR_GRUPO = 20;
export const MAXIMO_BLOQUEOS_POR_SEDE = 100;

/** Cuántas habitaciones de un tipo se apartan. */
export interface TipoApartado {
  readonly tipoId: string;
  readonly cuantas: number;
}

export interface HabitacionApartada {
  readonly habitacionId: string;
  /** El que se prometió. La habitación conserva el suyo mientras siga apartada. */
  readonly tipoId: string;
  /** Ya es una reserva del grupo. */
  readonly confirmada: boolean;
}

/** Habitaciones apartadas para un grupo hasta una fecha, sin venderlas (#93, ADR-0027). */
export interface Bloqueo extends Noches {
  readonly bloqueoId: string;
  readonly grupoId: string;
  /** El último día en que siguen apartadas: al siguiente vuelven solas a la venta. */
  readonly hasta: Fecha;
  /** Alguien las liberó antes, o ya se confirmaron todas. */
  readonly soltado: boolean;
}

export interface BloqueoConHabitaciones extends Bloqueo {
  readonly habitaciones: readonly HabitacionApartada[];
}

export const sigueVivo = ({ soltado, hasta }: Bloqueo, hoy: Fecha): boolean =>
  !soltado && hasta >= hoy;

export const sinConfirmar = (habitaciones: readonly HabitacionApartada[]) =>
  habitaciones.filter((h) => !h.confirmada);

export function apartables(noches: Noches): Resultado<Noches, ErrorReserva> {
  return diasEntre(noches.entrada, noches.salida) > MAXIMO_NOCHES_APARTADAS
    ? fallo(errorReserva('bloqueo.muy_largo'))
    : exito(noches);
}

/** Hasta cuándo se puede apartar: de hoy al día de la entrada. */
export function leerPlazo(
  escrita: string,
  { entrada }: Noches,
  hoy: Fecha,
): Resultado<Fecha, ErrorReserva> {
  const hasta = leerFecha(escrita);
  return hasta && hasta >= hoy && hasta <= entrada
    ? exito(hasta)
    : fallo(errorReserva('bloqueo.plazo_invalido'));
}
