import type { Fecha, Resultado } from '@gesthor/dominio';

export const ESTADOS_HOY = ['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'] as const;

/** Una reserva en su habitación. La noche de la salida no se ocupa. */
export interface EstadiaCalendario {
  readonly reservaId: string;
  /** El que se dicta por teléfono. */
  readonly numero: number;
  /** null: se reservó sin sus datos. */
  readonly huesped: string | null;
  /** null: no es de un grupo (#93). */
  readonly grupo: {
    readonly grupoId: string;
    readonly numero: number;
    readonly responsable: string | null;
  } | null;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  /** Sube con cada cambio: se manda al cambiarla. */
  readonly version: number;
  readonly personas: number;
  /** El tipo que se le vendió, solo si no es el de la habitación. */
  readonly tipoVendidoId: string | null;
}

export interface HabitacionCalendario {
  readonly habitacionId: string;
  readonly numero: string;
  readonly pisoId: string | null;
  readonly tipoId: string;
  /** Cómo está hoy; null: ya no se vende y solo se ve porque tiene reservas. */
  readonly estado: (typeof ESTADOS_HOY)[number] | null;
  readonly estadias: readonly EstadiaCalendario[];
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
