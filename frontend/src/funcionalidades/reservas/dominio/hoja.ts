import type { Fecha, Resultado } from '@gesthor/dominio';

import type { Trazos } from '@/compartido/dominio/trazos';

/** Lo que lee y firma quien llega (#98). El texto lo pone la API y se muestra tal cual. */
export interface HojaDeLlegada {
  readonly sede: string;
  readonly huesped: string;
  readonly habitacion: string;
  /** La primera noche que duerme ahí. */
  readonly llegada: Fecha;
  readonly salida: Fecha;
  readonly texto: string;
}

export interface HojaPorFirmar {
  readonly hoja: HojaDeLlegada;
  /** La de la hoja que se muestra: si cambió, la API no guarda la firma. */
  readonly huella: string;
}

export const IMPIDEN_FIRMAR = [
  'falta-huesped',
  'sin-autorizacion',
  'falta-permiso',
  'ya-termino',
  'no-disponible',
] as const;

export interface EstadoDeHoja {
  readonly llegadaId: string;
  /** null: ya se firmó o algo lo impide. */
  readonly porFirmar: HojaPorFirmar | null;
  /** Nunca impide alojarse. */
  readonly impide: (typeof IMPIDEN_FIRMAR)[number] | null;
  readonly firmada: {
    readonly en: string;
    /** false: retiró su autorización, o la de ahora no nombra la firma. */
    readonly seVe: boolean;
  } | null;
}

export type Firma =
  | { readonly tipo: 'trazo'; readonly trazos: Trazos }
  | { readonly tipo: 'nombre'; readonly nombre: string };

export interface PedidoDeFirma {
  readonly reservaId: string;
  readonly llegadaId: string;
  readonly huella: string;
  readonly firma: Firma;
}

export interface FirmaVista {
  readonly hoja: HojaDeLlegada;
  readonly firma: Firma;
  readonly en: string;
}

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no guardó nada. */
export type ErrorHoja =
  | 'sin-conexion'
  | 'inesperado'
  | 'muy-seguido'
  | 'no-disponible'
  | 'no-se-lee'
  | 'ya-firmada'
  | 'hoja-cambio'
  | 'sin-autorizacion'
  | 'falta-permiso'
  | 'deshecha'
  | 'no-encontrada'
  | 'pide-contrasena'
  | 'sin-permiso';
export type RespuestaHoja<T> = Promise<Resultado<T, ErrorHoja>>;

const SE_REINTENTA: ReadonlySet<ErrorHoja> = new Set([
  'sin-conexion',
  'inesperado',
  'muy-seguido',
  'no-disponible',
]);
/** La misma firma puede servir más tarde: no se borra. Repetirla no la guarda dos veces. */
export const seReintenta = (error: ErrorHoja): boolean => SE_REINTENTA.has(error);

/** Los mismos límites que aplica la API. */
export const LARGO_NOMBRE = { minimo: 2, maximo: 161 } as const;

export function errorNombreEscrito(nombre: string): string | null {
  const { length } = nombre.trim();
  if (length < LARGO_NOMBRE.minimo || !/\p{L}/u.test(nombre)) return 'Escriba su nombre completo.';
  return length > LARGO_NOMBRE.maximo ? 'Es muy largo. Escriba solo su nombre.' : null;
}
