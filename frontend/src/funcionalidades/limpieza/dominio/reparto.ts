import type { Resultado } from '@gesthor/dominio';

import type { HabitacionTablero, Tablero } from './estado-limpieza';

export interface PersonaAsignable {
  readonly miembroId: string;
  readonly nombre: string;
  readonly camarera: boolean;
}

export interface Tarea extends HabitacionTablero {
  /** Quien durmió ahí sale hoy o sigue; null si nadie. */
  readonly situacion: 'sale' | 'sigue' | null;
  /** Quien salía hoy ya hizo el check-out (#102). */
  readonly yaSalio: boolean;
}

export interface HabitacionReparto extends Tarea {
  /** Quién la tiene hoy; null si nadie. */
  readonly asignadaA: string | null;
}

export interface Reparto {
  readonly fecha: string;
  readonly pisos: Tablero['pisos'];
  readonly personas: readonly PersonaAsignable[];
  readonly habitaciones: readonly HabitacionReparto[];
}

export interface TareaPropia extends Tarea {
  /** El cambio que la dejó así; se manda al marcarla (#104). null si nunca se ha marcado. */
  readonly cambioId: string | null;
}

export interface MisTareas {
  /** El día de la lista. */
  readonly fecha: string;
  readonly pisos: Tablero['pisos'];
  readonly tareas: readonly TareaPropia[];
}

/** De quién se veía a quién queda. */
export interface CambioReparto {
  readonly habitacionId: string;
  readonly miembroId: string | null;
  readonly visto: string | null;
}

export type ErrorReparto = {
  readonly tipo:
    'sin-conexion' | 'inesperado' | 'sin-permiso' | 'otro-dia' | 'repartio-otro' | 'no-disponible';
};
export type RespuestaReparto<T> = Promise<Resultado<T, ErrorReparto>>;

export const estaLista = ({ estado }: HabitacionTablero): boolean =>
  estado === 'limpia' || estado === 'inspeccionada';

/** Alguien ya la limpió hoy. Una limpia que aún no tiene nadie sí falta: durmieron en ella. */
export const yaSeHizo = (habitacion: HabitacionReparto): boolean =>
  habitacion.asignadaA !== null && estaLista(habitacion);

/** Hay que limpiarla hoy, o ya se le dio a alguien. */
export const entraEnElReparto = ({ estado, situacion, asignadaA }: HabitacionReparto): boolean =>
  estado !== 'fuera-de-servicio' &&
  (asignadaA !== null || estado === 'sucia' || situacion !== null);

/** Hay a quién darle habitaciones: en un hotel sin camareras no se ofrece repartir. */
export const seReparte = ({ personas, habitaciones }: Reparto): boolean =>
  (personas.some((p) => p.camarera) && habitaciones.some(entraEnElReparto)) ||
  yaSeRepartio({ habitaciones });

export const yaSeRepartio = ({ habitaciones }: Pick<Reparto, 'habitaciones'>): boolean =>
  habitaciones.some((h) => h.asignadaA !== null);
