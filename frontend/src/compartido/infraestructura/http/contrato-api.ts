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
import type { CuerpoDe, OpcionesEnvioDe, RespuestaExitoDe, RutaDe } from './tipos-mutacion';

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

/** Rutas PUT del contrato: reemplazan un recurso entero (p. ej. los roles de un miembro). */
export type RutaPut = RutaDe<paths, 'put'>;
export type CuerpoPut<R extends RutaPut> = CuerpoDe<paths, R, 'put'>;
export type RespuestaPutExito<R extends RutaPut> = RespuestaExitoDe<paths, R, 'put'>;
export type OpcionesEnvio<R extends RutaPost> = OpcionesEnvioDe<paths, R, 'post'>;
export type OpcionesPut<R extends RutaPut> = OpcionesEnvioDe<paths, R, 'put'>;

/** Rutas PATCH del contrato: cambian solo los campos que viajan (p. ej. editar una sede). */
export type RutaPatch = RutaDe<paths, 'patch'>;
export type CuerpoPatch<R extends RutaPatch> = CuerpoDe<paths, R, 'patch'>;
export type RespuestaPatchExito<R extends RutaPatch> = RespuestaExitoDe<paths, R, 'patch'>;
export type OpcionesPatch<R extends RutaPatch> = OpcionesEnvioDe<paths, R, 'patch'>;

/** Rutas DELETE del contrato: sin cuerpo; responden 204. */
export type RutaDelete = RutaDe<paths, 'delete'>;
export type OpcionesDelete<R extends RutaDelete> = OpcionesEnvioDe<paths, R, 'delete'>;
