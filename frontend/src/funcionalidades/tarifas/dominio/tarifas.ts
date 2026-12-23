import type { Dinero, Fecha } from '@gesthor/dominio';

import type { Plan } from './planes';
import type { PorPersonas, PrecioNoche } from './precio-por-personas';

/** Lo que vale la noche de cada tipo en una sede (#71), tal como lo define la API. */
export interface PrecioDeTipo extends PrecioNoche {
  readonly tipoId: string;
}

/** Noches de `desde` a `hasta`, las dos incluidas, con otros precios o con una estancia mínima (#79). */
export interface DatosTemporada {
  readonly nombre: string;
  readonly desde: Fecha;
  readonly hasta: Fecha;
  /** Las que reserva, como poco, quien entra en esas noches; null: sin mínimo. */
  readonly estanciaMinima: number | null;
  /** Los tipos que no están aquí cobran su precio normal. */
  readonly precios: readonly PrecioDeTipo[];
}
export interface Temporada extends DatosTemporada {
  readonly temporadaId: string;
}

export interface Tarifas {
  /** El día de hoy en el hotel, según la API: el reloj del celular puede estar mal. */
  readonly hoy: Fecha;
  readonly base: readonly PrecioDeTipo[];
  readonly temporadas: readonly Temporada[];
  /** Los que se pueden elegir al reservar, por nombre. */
  readonly planes: readonly Plan[];
}

/** El precio nuevo de un tipo; null lo quita de la temporada. Sin `porPersonas`: era fijo y sigue fijo. */
export interface CambioPrecio {
  readonly tipoId: string;
  readonly precio: Dinero | null;
  readonly porPersonas?: PorPersonas | null;
}
/** Una temporada por crear, con lo que se manda de cada precio. */
export type TemporadaNueva = Omit<Temporada, 'precios'> & {
  readonly precios: readonly CambioPrecio[];
};
export type CambiosTemporada = Partial<
  Pick<DatosTemporada, 'nombre' | 'desde' | 'hasta' | 'estanciaMinima'> & {
    precios: readonly CambioPrecio[];
  }
>;

/** Lo que hace falta saber de un tipo para ponerle precio. */
export interface Tipo {
  readonly tipoId: string;
  readonly nombre: string;
  readonly capacidad: number;
}

/** Lo escrito de un tipo: los montos, solo cifras. Al volver a precio fijo, lo demás se guarda por si se arrepiente. */
export interface PrecioEscrito {
  readonly capacidad: number;
  readonly precio: string;
  readonly segunPersonas: boolean;
  /** Cuántas cubre el precio, si caben más de dos. */
  readonly incluidas: number;
  readonly una: string;
  /** «0» dice que no se cobra. */
  readonly adicional: string;
  /** En una temporada, lo que el normal cobra en esos dos campos; vacío si no lo cobra. */
  readonly normal: { readonly una: string; readonly adicional: string };
}
export type PreciosEscritos = Readonly<Record<string, PrecioEscrito>>;

export type Campos = Readonly<Record<string, string>>;
export const campoPrecio = (tipoId: string): string => `precio.${tipoId}`;

/** - datos: hay campos marcados. - rechazado: una regla que no es de un campo, con el mensaje de la API. */
export type ErrorTarifas =
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'no-encontrado' }
  | { readonly tipo: 'plan-no-encontrado' }
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'datos'; readonly campos: Campos }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

const buscar = (precios: readonly PrecioDeTipo[], tipoId: string): PrecioDeTipo | null =>
  precios.find((p) => p.tipoId === tipoId) ?? null;

export const precioNormal = (tarifas: Tarifas, tipoId: string): PrecioDeTipo | null =>
  buscar(tarifas.base, tipoId);

/** Las demás temporadas: una nunca se cruza consigo misma, aunque ya haya quedado guardada. */
export const sinTemporada = (tarifas: Tarifas, temporadaId: string): Tarifas => ({
  ...tarifas,
  temporadas: tarifas.temporadas.filter((t) => t.temporadaId !== temporadaId),
});

export const temporadaDe = (noche: Fecha, { temporadas }: Tarifas): Temporada | null =>
  temporadas.find((t) => t.desde <= noche && noche <= t.hasta) ?? null;

/** Lo que se cobra esta noche: el de la temporada que rige, o el normal si esta no lo cambia. */
export function precioDeHoy(tarifas: Tarifas, tipoId: string) {
  const normal = precioNormal(tarifas, tipoId);
  const temporada = temporadaDe(tarifas.hoy, tarifas);
  const especial = temporada ? buscar(temporada.precios, tipoId) : null;
  return { rige: especial ?? normal, normal: especial ? normal : null };
}
