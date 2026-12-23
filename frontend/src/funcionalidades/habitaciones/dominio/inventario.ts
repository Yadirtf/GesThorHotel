/** Lo que el hotel vende en una sede (#65), tal como lo define la API. */
export interface Piso {
  readonly pisoId: string;
  readonly nombre: string;
}

export const CLASES_CAMA = [
  'sencilla',
  'semidoble',
  'doble',
  'queen',
  'king',
  'camarote',
  'sofa-cama',
] as const;
export type ClaseCama = (typeof CLASES_CAMA)[number];
export type Camas = Readonly<Partial<Record<ClaseCama, number>>>;

export const AMENIDADES = [
  'aire-acondicionado',
  'ventilador',
  'agua-caliente',
  'bano-privado',
  'televisor',
  'nevera',
  'cocineta',
  'caja-fuerte',
  'balcon',
  'vista',
  'jacuzzi',
  'accesible',
] as const;
export type Amenidad = (typeof AMENIDADES)[number];

export interface DatosTipo {
  readonly nombre: string;
  readonly capacidad: number;
  readonly camas: Camas;
  readonly amenidades: readonly Amenidad[];
}
export interface TipoHabitacion extends DatosTipo {
  readonly tipoId: string;
}

export interface DatosHabitacion {
  readonly numero: string;
  readonly tipoId: string;
  /** null si el hotel no trabaja por pisos. */
  readonly pisoId: string | null;
}
export interface Habitacion extends DatosHabitacion {
  readonly habitacionId: string;
  readonly estado: 'activa' | 'inactiva';
}

export interface Inventario {
  readonly pisos: readonly Piso[];
  readonly tipos: readonly TipoHabitacion[];
  readonly habitaciones: readonly Habitacion[];
}

/** Habitaciones de un tipo y un piso que se agregan juntas: entran todas o ninguna. */
export interface Lote {
  readonly tipoId: string;
  /** Con `nombre`, el piso es nuevo y se crea en el mismo paso. */
  readonly piso: { readonly pisoId: string; readonly nombre?: string } | null;
  readonly habitaciones: readonly { readonly habitacionId: string; readonly numero: string }[];
}

/** Los mismos topes que aplica la API. */
export const MAXIMO_LOTE = 50;
export const MAXIMO_HABITACIONES = 500;
export const MAXIMO_PISOS = 50;
export const MAXIMO_POR_CLASE = 10;
export const MAXIMO_CAMAS = 20;
export const MAXIMO_CAPACIDAD = 20;

/**
 * - datos: hay campos marcados; las habitaciones de un lote llegan como `habitaciones.3.numero`.
 * - rechazado: una regla que no es de un campo (tope, tiene habitaciones…), con el mensaje de la API.
 */
export type ErrorInventario =
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'no-encontrado' }
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'datos'; readonly campos: Readonly<Record<string, string>> }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };
