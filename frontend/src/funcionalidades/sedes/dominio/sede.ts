/** Una sede del hotel tal como la gestiona el dueño (#63). */
export interface Sede {
  readonly sedeId: string;
  readonly nombre: string;
  /** null en sedes creadas antes de que se pidiera: la pantalla pide elegirlo. */
  readonly municipio: { readonly codigo: string; readonly nombre: string } | null;
  readonly rnt: string | null;
  readonly estado: 'activa' | 'inactiva';
}

/** Lo que escribe el dueño. `rnt` vacío es «aún no lo tengo». */
export interface DatosSede {
  readonly nombre: string;
  readonly municipioCodigo: string;
  readonly rnt: string;
}

export interface NuevaSede extends DatosSede {
  /** Lo genera la app una vez por formulario: reintentar no crea otra sede. */
  readonly sedeId: string;
}

/** Solo lo que cambia; `rnt: null` lo quita. */
export interface CambiosSede {
  readonly nombre?: string;
  readonly municipioCodigo?: string;
  readonly rnt?: string | null;
}

export type CampoSede = 'nombre' | 'municipioCodigo' | 'rnt';
export type ErroresSede = Partial<Readonly<Record<CampoSede, string>>>;

/** Más sedes que esto no tiene un hotel de este segmento; la API aplica el mismo tope. */
export const MAXIMO_SEDES = 50;

/**
 * - rechazado: una regla de las sedes (última activa, tope…): trae el mensaje de la API.
 * - datos: la API o la validación local señalaron campos del formulario.
 */
export type ErrorSedes =
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'no-encontrada' }
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'datos'; readonly campos: ErroresSede }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };
