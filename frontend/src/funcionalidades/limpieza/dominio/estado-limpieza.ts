import type { Resultado } from '@gesthor/dominio';

import type { Permiso } from '@/compartido/dominio/roles';

/** Cómo está cada habitación hoy, en el orden en que se trabaja (ADR-0018). */
export const ESTADOS = ['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'] as const;
export type EstadoLimpieza = (typeof ESTADOS)[number];

export interface HabitacionTablero {
  readonly habitacionId: string;
  readonly numero: string;
  readonly pisoId: string | null;
  readonly estado: EstadoLimpieza;
}

export interface Tablero {
  readonly pisos: readonly { readonly pisoId: string; readonly nombre: string }[];
  readonly habitaciones: readonly HabitacionTablero[];
}

/** Un cambio pedido: de cómo la veía la persona a cómo la deja. */
export interface CambioEstado {
  readonly habitacionId: string;
  readonly numero: string;
  readonly antes: EstadoLimpieza;
  readonly nuevo: EstadoLimpieza;
}

export type ErrorLimpieza = {
  readonly tipo:
    | 'sin-conexion'
    | 'inesperado'
    | 'sin-permiso'
    | 'no-esta'
    | 'no-es-tuya'
    | 'cambio-otro'
    | 'otro-dia'
    /** La API no la entiende: repetirla igual no sirve. */
    | 'no-valida';
};
export type Respuesta<T> = Promise<Resultado<T, ErrorLimpieza>>;

/** El permiso depende de cómo quede la habitación. La API lo vuelve a comprobar. */
const PERMISO_PARA: Readonly<Record<EstadoLimpieza, Permiso>> = {
  sucia: 'estados.gestionar',
  limpia: 'estados.limpiar',
  inspeccionada: 'estados.inspeccionar',
  'fuera-de-servicio': 'estados.gestionar',
};

export const puedeDejar = (estado: EstadoLimpieza, permisos: readonly Permiso[]): boolean =>
  permisos.includes(PERMISO_PARA[estado]);

export interface Accion {
  readonly texto: string;
  readonly nuevo: EstadoLimpieza;
}

const ENSUCIAR: Accion = { texto: 'Marcar como sucia', nuevo: 'sucia' };
const APARTAR: Accion = { texto: 'Dejar fuera de servicio', nuevo: 'fuera-de-servicio' };
/** Lo que se hace desde cada estado; la primera es la más usual. */
const ACCIONES: Readonly<Record<EstadoLimpieza, readonly Accion[]>> = {
  sucia: [{ texto: 'Ya está limpia', nuevo: 'limpia' }, APARTAR],
  limpia: [{ texto: 'Ya la inspeccioné', nuevo: 'inspeccionada' }, ENSUCIAR, APARTAR],
  inspeccionada: [ENSUCIAR, APARTAR],
  // Tras un arreglo hay que limpiarla: no vuelve lista.
  'fuera-de-servicio': [{ texto: 'Ya se puede usar', nuevo: 'sucia' }],
};

export const accionesDe = (
  estado: EstadoLimpieza,
  permisos: readonly Permiso[],
): readonly Accion[] => ACCIONES[estado].filter(({ nuevo }) => puedeDejar(nuevo, permisos));
