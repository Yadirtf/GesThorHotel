/** Lo que el hotel vende en una sede (#65): sus pisos, sus tipos de habitación y sus habitaciones. */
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
/** Cuántas camas hay de cada clase; una clase que no está es que no hay. */
export type Camas = Readonly<Partial<Record<ClaseCama, number>>>;

/** Solo lo que está dentro de la habitación: wifi, piscina o parqueadero son del hotel. */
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
  /** Personas que pueden dormir. */
  readonly capacidad: number;
  readonly camas: Camas;
  readonly amenidades: readonly Amenidad[];
}
export interface TipoHabitacion extends DatosTipo {
  readonly tipoId: string;
}

/**
 * Si la habitación está en el inventario. Una inactiva ni se vende ni se cobra (ADR-0011). Sucia, limpia o fuera
 * de servicio son otra cosa: el estado del día, de #81.
 */
export type EstadoHabitacion = 'activa' | 'inactiva';

export interface DatosHabitacion {
  readonly numero: string;
  readonly tipoId: string;
  /** null si el hotel no trabaja por pisos (cabañas, casas). */
  readonly pisoId: string | null;
}
export interface Habitacion extends DatosHabitacion {
  readonly habitacionId: string;
  readonly estado: EstadoHabitacion;
}

export interface Inventario {
  readonly pisos: readonly Piso[];
  readonly tipos: readonly TipoHabitacion[];
  readonly habitaciones: readonly Habitacion[];
}

/** Topes por sede, contando las inactivas: muy por encima de un hotel de este segmento. */
export const MAXIMO_PISOS = 50;
export const MAXIMO_TIPOS = 50;
export const MAXIMO_HABITACIONES = 500;
/** Habitaciones que se agregan de una vez: un piso y un tipo. Más que eso es la carga de #78. */
export const MAXIMO_LOTE = 50;
export const MAXIMO_POR_CLASE = 10;
export const MAXIMO_CAMAS = 20;
export const MAXIMO_CAPACIDAD = 20;
