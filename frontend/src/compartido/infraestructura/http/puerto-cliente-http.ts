import type { Resultado } from '@gesthor/dominio';
import type { z } from 'zod';

import type {
  CuerpoPatch,
  CuerpoPost,
  CuerpoPut,
  OpcionesDelete,
  OpcionesEnvio,
  OpcionesGet,
  OpcionesPatch,
  OpcionesPut,
  RespuestaGet,
  RespuestaPatchExito,
  RespuestaPostExito,
  RespuestaPutExito,
  RutaDelete,
  RutaGet,
  RutaPatch,
  RutaPost,
  RutaPut,
} from './contrato-api';
import type { ErrorHttp } from './error-http';
import type { EsquemaDelContrato } from './tipos-contrato';

/** Lo que las funcionalidades piden a la API: rutas, cuerpos y respuestas atados al contrato generado. */
export interface ClienteHttp {
  /**
   * GET a una ruta del contrato. Valida el cuerpo de las respuestas 2xx con `esquema`, que debe
   * producir exactamente el tipo del contrato; si no lo cumple, el error es `formato`. Los cuerpos
   * de error llegan sin validar en `ErrorHttp.cuerpo`.
   */
  obtener<R extends RutaGet, S extends z.ZodType>(
    ruta: R,
    esquema: S & EsquemaDelContrato<S, RespuestaGet<R>>,
    ...opciones: OpcionesGet<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;

  /**
   * POST a una ruta del contrato con el cuerpo que el contrato pide (undefined si no lleva). Valida la
   * respuesta 2xx con `esquema` (tipo exacto del 201, o del 200, o undefined si es 204). No reintenta:
   * un POST no es idempotente. Lleva la cabecera anti-CSRF (ADR-0012); la cookie de sesión, solo con
   * `conCookie` (iniciar, renovar y cerrar sesión). `parametros` es obligatorio si la ruta los tiene.
   */
  enviar<R extends RutaPost, S extends z.ZodType>(
    ruta: R,
    cuerpo: CuerpoPost<R>,
    esquema: S & EsquemaDelContrato<S, RespuestaPostExito<R>>,
    ...opciones: OpcionesEnvio<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;

  /** PUT a una ruta del contrato: reemplaza el recurso entero. Mismas reglas que `enviar`. */
  reemplazar<R extends RutaPut, S extends z.ZodType>(
    ruta: R,
    cuerpo: CuerpoPut<R>,
    esquema: S & EsquemaDelContrato<S, RespuestaPutExito<R>>,
    ...opciones: OpcionesPut<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;

  /** PATCH a una ruta del contrato: cambia solo lo que viaja en el cuerpo. Mismas reglas que `enviar`. */
  actualizar<R extends RutaPatch, S extends z.ZodType>(
    ruta: R,
    cuerpo: CuerpoPatch<R>,
    esquema: S & EsquemaDelContrato<S, RespuestaPatchExito<R>>,
    ...opciones: OpcionesPatch<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;

  /** DELETE a una ruta del contrato: sin cuerpo y con respuesta 204. Mismas reglas que `enviar`. */
  eliminar<R extends RutaDelete>(
    ruta: R,
    ...opciones: OpcionesDelete<R>
  ): Promise<Resultado<undefined, ErrorHttp>>;
}
