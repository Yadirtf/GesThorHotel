import type { z } from 'zod';

import type { CuerpoDe, RespuestaDe, RespuestaExitoDe, RutaDe } from './tipos-mutacion';

/**
 * Tipos genéricos sobre cualquier `paths` de openapi-typescript. Están separados del contrato real
 * (contrato-api.ts) para poder probarlos con contratos inventados (tipos-contrato.test.ts).
 */
type Rutas = object;

/** Rutas que aceptan GET. */
export type RutaGetDe<P extends Rutas> = {
  [R in keyof P]: P[R] extends { get: object } ? R & string : never;
}[keyof P];

type OperacionGet<P extends Rutas, R extends RutaGetDe<P>> = P[R] extends { get: infer O }
  ? O
  : never;

type Parametros<O, D extends 'path' | 'query'> = O extends { parameters: { [K in D]?: infer X } }
  ? NonNullable<X>
  : never;

/** Parámetros de la ruta (`{id}`) y de consulta (`?pagina=2`) según el contrato. */
export type ParametrosRutaDe<P extends Rutas, R extends RutaGetDe<P>> = Parametros<
  OperacionGet<P, R>,
  'path'
>;
export type ParametrosConsultaDe<P extends Rutas, R extends RutaGetDe<P>> = Parametros<
  OperacionGet<P, R>,
  'query'
>;

/** La API está en otro origen: sus cookies solo viajan si se pide (hoy, la del dispositivo compartido). */
interface ConCookie {
  readonly conCookie?: boolean;
}

/**
 * Argumentos opcionales de `obtener`: obligatorios si la ruta tiene parámetros, prohibidos si no
 * tiene ninguno. Así no se puede llamar a `/reservas/{id}` sin el id.
 */
export type OpcionesGetDe<P extends Rutas, R extends RutaGetDe<P>> = [
  ParametrosRutaDe<P, R>,
] extends [never]
  ? [ParametrosConsultaDe<P, R>] extends [never]
    ? [opciones?: ConCookie]
    : [opciones?: ConCookie & { readonly consulta?: ParametrosConsultaDe<P, R> }]
  : [
      opciones: ConCookie & {
        readonly parametros: ParametrosRutaDe<P, R>;
        readonly consulta?: ParametrosConsultaDe<P, R>;
      },
    ];

/** Cuerpo JSON que el contrato promete para una ruta GET y un estado HTTP; never si no existe. */
export type RespuestaGetDe<P extends Rutas, R extends RutaGetDe<P>, E extends number = 200> =
  OperacionGet<P, R> extends { responses: infer Respuestas }
    ? E extends keyof Respuestas
      ? Respuestas[E] extends { content: { 'application/json': infer Cuerpo } }
        ? Cuerpo
        : never
      : never
    : never;

/** Rutas que aceptan POST (alias del tipo general de mutaciones). */
export type RutaPostDe<P extends Rutas> = RutaDe<P, 'post'>;
export type CuerpoPostDe<P extends Rutas, R extends RutaPostDe<P>> = CuerpoDe<P, R, 'post'>;
export type RespuestaPostDe<
  P extends Rutas,
  R extends RutaPostDe<P>,
  E extends number = 201,
> = RespuestaDe<P, R, 'post', E>;

/**
 * Igualdad exacta de tipos (no solo asignabilidad en un sentido). Compara dos funciones genéricas:
 * TypeScript solo las da por iguales si A y B son idénticos.
 */
/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- el genérico es el truco */
export type Igual<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/* eslint-enable @typescript-eslint/no-unnecessary-type-parameters */

/**
 * Exige que el esquema zod produzca exactamente el tipo del contrato. Si el backend agrega, quita o
 * cambia un campo, la llamada deja de compilar y el error nombra el tipo esperado.
 */
export type EsquemaDelContrato<S extends z.ZodType, T> =
  Igual<z.output<S>, T> extends true
    ? unknown
    : { readonly 'el esquema no coincide con el contrato': T };

/** Lo que devuelve un POST exitoso: el 201, si no el 200, y undefined si solo responde 204. */
export type RespuestaPostExitoDe<P extends Rutas, R extends RutaPostDe<P>> = RespuestaExitoDe<
  P,
  R,
  'post'
>;
