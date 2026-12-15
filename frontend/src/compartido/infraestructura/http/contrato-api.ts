import type { paths } from './contrato-api.gen';
import type {
  CuerpoPostDe,
  OpcionesGetDe,
  ParametrosConsultaDe,
  ParametrosRutaDe,
  RespuestaGetDe,
  RespuestaPostDe,
  RespuestaPostExitoDe,
  RutaGetDe,
  RutaPostDe,
} from './tipos-contrato';

/**
 * Tipos del cliente HTTP atados al contrato generado (contrato-api.gen.ts, que sale de
 * backend/openapi.json). Si el backend cambia una ruta o una respuesta y nadie regenera el cliente,
 * el CI falla; si se regenera, `tsc` señala cada adaptador afectado.
 */
export type RutaGet = RutaGetDe<paths>;
export type RespuestaGet<R extends RutaGet, E extends number = 200> = RespuestaGetDe<paths, R, E>;
export type ParametrosRuta<R extends RutaGet> = ParametrosRutaDe<paths, R>;
export type ParametrosConsulta<R extends RutaGet> = ParametrosConsultaDe<paths, R>;
export type OpcionesGet<R extends RutaGet> = OpcionesGetDe<paths, R>;
export type RutaPost = RutaPostDe<paths>;
export type CuerpoPost<R extends RutaPost> = CuerpoPostDe<paths, R>;
export type RespuestaPost<R extends RutaPost, E extends number = 201> = RespuestaPostDe<
  paths,
  R,
  E
>;
export type RespuestaPostExito<R extends RutaPost> = RespuestaPostExitoDe<paths, R>;
