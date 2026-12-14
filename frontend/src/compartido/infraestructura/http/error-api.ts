import { z } from 'zod';

import type { components } from './contrato-api.gen';
import type { EsquemaDelContrato } from './tipos-contrato';

/** Cuerpo de error común de la API (ErrorApi del contrato). */
export type ErrorApi = components['schemas']['ErrorApi'];

/** Devuelve el esquema tal cual; solo compila si produce exactamente ErrorApi. */
function delContrato<S extends z.ZodType>(esquema: S & EsquemaDelContrato<S, ErrorApi>): S {
  return esquema;
}

/**
 * Valida en tiempo de ejecución el cuerpo de un error (el cliente HTTP lo entrega sin validar). Si el
 * contrato cambia la forma de ErrorApi, deja de compilar.
 */
export const esquemaErrorApi = delContrato(
  z.object({
    estado: z.number(),
    mensaje: z.string(),
    codigo: z.string().exactOptional(),
    campos: z.record(z.string(), z.string()).exactOptional(),
  }),
);
