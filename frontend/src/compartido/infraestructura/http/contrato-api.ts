import type { paths } from './contrato-api.gen';

/**
 * Tipos del cliente HTTP a partir del contrato generado (contrato-api.gen.ts, que sale de
 * backend/openapi.json). Si el backend cambia una ruta o una respuesta y nadie regenera el cliente,
 * el CI falla; si se regenera, `tsc` señala cada pantalla afectada.
 */
export type RutaGet = {
  [R in keyof paths]: paths[R] extends { get: object } ? R : never;
}[keyof paths];

/** Cuerpo JSON que el contrato promete para una ruta GET y un estado HTTP. */
export type RespuestaGet<R extends RutaGet, E extends number = 200> = paths[R]['get'] extends {
  responses: infer Respuestas;
}
  ? E extends keyof Respuestas
    ? Respuestas[E] extends { content: { 'application/json': infer Cuerpo } }
      ? Cuerpo
      : never
    : never
  : never;
