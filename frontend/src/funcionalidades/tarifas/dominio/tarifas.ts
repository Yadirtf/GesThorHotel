import type { Dinero, Fecha } from '@gesthor/dominio';

/** Lo que vale la noche de cada tipo en una sede (#71), tal como lo define la API. */
export interface PrecioDeTipo {
  readonly tipoId: string;
  readonly precio: Dinero;
}

/** Noches de `desde` a `hasta`, las dos incluidas, en las que rigen otros precios. */
export interface DatosTemporada {
  readonly nombre: string;
  readonly desde: Fecha;
  readonly hasta: Fecha;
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
}

/** El precio nuevo de un tipo; null lo quita de la temporada. */
export interface CambioPrecio {
  readonly tipoId: string;
  readonly precio: Dinero | null;
}
export type CambiosTemporada = Partial<
  Pick<DatosTemporada, 'nombre' | 'desde' | 'hasta'> & { precios: readonly CambioPrecio[] }
>;

/** Lo que hace falta saber de un tipo para ponerle precio. */
export interface Tipo {
  readonly tipoId: string;
  readonly nombre: string;
}

/** Lo escrito en cada campo de precio: solo cifras, por tipo. */
export type PreciosEscritos = Readonly<Record<string, string>>;

export type Campos = Readonly<Record<string, string>>;
export const campoPrecio = (tipoId: string): string => `precio.${tipoId}`;

/** - datos: hay campos marcados. - rechazado: una regla que no es de un campo, con el mensaje de la API. */
export type ErrorTarifas =
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'no-encontrado' }
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'datos'; readonly campos: Campos }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

const buscar = (precios: readonly PrecioDeTipo[], tipoId: string): Dinero | null =>
  precios.find((p) => p.tipoId === tipoId)?.precio ?? null;

export const precioNormal = (tarifas: Tarifas, tipoId: string): Dinero | null =>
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
  return { precio: especial ?? normal, normal: especial ? normal : null };
}
