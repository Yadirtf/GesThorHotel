import type { Fecha, Resultado } from '@gesthor/dominio';

export const ESTADOS_HOY = ['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'] as const;

interface GrupoCalendario {
  readonly grupoId: string;
  readonly numero: number;
  readonly responsable: string | null;
}

/** Una reserva en su habitación. La noche de la salida no se ocupa. */
export interface EstadiaCalendario {
  readonly reservaId: string;
  /** El que se dicta por teléfono. */
  readonly numero: number;
  /** null: se reservó sin sus datos. */
  readonly huesped: string | null;
  /** null: no es de un grupo (#93). */
  readonly grupo: GrupoCalendario | null;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  /** Sube con cada cambio: se manda al cambiarla. */
  readonly version: number;
  readonly personas: number;
  /** El tipo que se le vendió, solo si no es el de la habitación. */
  readonly tipoVendidoId: string | null;
  /** Ya hizo su check-in (#98). */
  readonly alojado: boolean;
  /** Ya hizo el check-out (#102). */
  readonly yaSalio: boolean;
  /** Desde qué noche está en esta habitación; null si es la misma desde que entró. */
  readonly habitacionDesde: Fecha | null;
}

/** Guardada para un grupo sin venderla: no se puede vender, pero tampoco llega nadie todavía (#93). */
export interface ApartadaCalendario {
  readonly bloqueoId: string;
  readonly grupo: GrupoCalendario;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  /** El último día en que sigue apartada. */
  readonly hasta: Fecha;
}

/** Las noches que alguien durmió aquí antes de pasar a otra (#103). La de `hasta` ya no. */
export interface DejadaCalendario {
  readonly reservaId: string;
  readonly desde: Fecha;
  readonly hasta: Fecha;
}

export interface HabitacionCalendario {
  readonly habitacionId: string;
  readonly numero: string;
  readonly pisoId: string | null;
  readonly tipoId: string;
  /** Cómo está hoy; null: ya no se vende y solo se ve porque tiene reservas. */
  readonly estado: (typeof ESTADOS_HOY)[number] | null;
  readonly estadias: readonly EstadiaCalendario[];
  readonly apartadas: readonly ApartadaCalendario[];
  readonly dejadas: readonly DejadaCalendario[];
}

export interface TipoCalendario {
  readonly tipoId: string;
  readonly nombre: string;
  readonly capacidad: number;
}

/** De `desde` a `hasta`, sin incluir `hasta`. */
export interface Calendario {
  readonly hoy: Fecha;
  readonly desde: Fecha;
  readonly hasta: Fecha;
  readonly pisos: readonly { readonly pisoId: string; readonly nombre: string }[];
  readonly tipos: readonly TipoCalendario[];
  readonly habitaciones: readonly HabitacionCalendario[];
}

export type ErrorCalendario =
  'sin-conexion' | 'sin-permiso' | 'pide-contrasena' | 'fechas' | 'inesperado';
export type RespuestaCalendario = Promise<Resultado<Calendario, ErrorCalendario>>;
