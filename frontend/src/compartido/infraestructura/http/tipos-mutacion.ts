/**
 * Tipos de las rutas que cambian algo (POST, PUT, PATCH y DELETE) sobre cualquier `paths` de openapi-typescript. Un solo
 * juego de tipos para todos los métodos: lo único que cambia es la clave de la operación.
 */
type Rutas = object;

export type MetodoMutacion = 'post' | 'put' | 'patch' | 'delete';

/** Rutas que aceptan el método M. */
export type RutaDe<P extends Rutas, M extends MetodoMutacion> = {
  [R in keyof P]: P[R] extends Record<M, object> ? R & string : never;
}[keyof P];

type Operacion<P extends Rutas, R extends keyof P, M extends MetodoMutacion> =
  P[R] extends Record<M, infer O> ? O : never;

/** Cuerpo JSON que el contrato pide; undefined si la ruta no lleva cuerpo. */
export type CuerpoDe<P extends Rutas, R extends RutaDe<P, M>, M extends MetodoMutacion> =
  Operacion<P, R, M> extends {
    requestBody: { content: { 'application/json': infer Cuerpo } };
  }
    ? Cuerpo
    : undefined;

/** Cuerpo JSON que el contrato promete para un estado HTTP; never si no existe. */
export type RespuestaDe<
  P extends Rutas,
  R extends RutaDe<P, M>,
  M extends MetodoMutacion,
  E extends number,
> =
  Operacion<P, R, M> extends { responses: infer Respuestas }
    ? E extends keyof Respuestas
      ? Respuestas[E] extends { content: { 'application/json': infer Cuerpo } }
        ? Cuerpo
        : never
      : never
    : never;

/** El cuerpo del 201 si existe, si no el del 200 o el del 202 (se hace en cola), y undefined si solo responde 204. */
export type RespuestaExitoDe<P extends Rutas, R extends RutaDe<P, M>, M extends MetodoMutacion> = [
  RespuestaDe<P, R, M, 201>,
] extends [never]
  ? [RespuestaDe<P, R, M, 200>] extends [never]
    ? [RespuestaDe<P, R, M, 202>] extends [never]
      ? undefined
      : RespuestaDe<P, R, M, 202>
    : RespuestaDe<P, R, M, 200>
  : RespuestaDe<P, R, M, 201>;

type ParametrosRuta<P extends Rutas, R extends RutaDe<P, M>, M extends MetodoMutacion> =
  Operacion<P, R, M> extends { parameters: { path?: infer X } } ? NonNullable<X> : never;

/**
 * Opciones de un envío: `parametros` obligatorios si la ruta los tiene (`/equipo/{miembroId}/roles`) y
 * prohibidos si no. `conCookie` solo para las rutas de sesión que la piden; `publica` para las rutas sin
 * sesión (p. ej. la invitación): no llevan el token ni la sede aunque haya una sesión abierta.
 */
export type OpcionesEnvioDe<P extends Rutas, R extends RutaDe<P, M>, M extends MetodoMutacion> = [
  ParametrosRuta<P, R, M>,
] extends [never]
  ? [opciones?: ExtrasEnvio]
  : [opciones: { readonly parametros: ParametrosRuta<P, R, M> } & ExtrasEnvio];

interface ExtrasEnvio {
  readonly conCookie?: boolean;
  readonly publica?: boolean;
  /** Termina de enviarse aunque la persona se vaya de la página. */
  readonly alSalir?: boolean;
}
