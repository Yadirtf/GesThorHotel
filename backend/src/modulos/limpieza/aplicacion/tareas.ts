import type { HabitacionPorRepartir } from '../dominio/reparto';
import type { Situacion, TableroDeLimpieza } from './puertos/reparto';

export interface Tarea extends Omit<HabitacionPorRepartir, 'marcadaEn' | 'cambioId'> {
  /** null si nadie durmió ahí. */
  readonly situacion: Situacion['situacion'] | null;
  readonly yaSalio: boolean;
}

/** Sin la hora en que se marcó: no hace falta para limpiar y haría distinta cada respuesta. */
export const tareasDe = ({ habitaciones, ocupacion }: TableroDeLimpieza): readonly Tarea[] =>
  habitaciones.map(({ habitacionId, numero, pisoId, estado }) => ({
    habitacionId,
    numero,
    pisoId,
    estado,
    ...(ocupacion.get(habitacionId) ?? { situacion: null, yaSalio: false }),
  }));
