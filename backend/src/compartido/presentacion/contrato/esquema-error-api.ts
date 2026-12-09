import { z } from 'zod';

/** Cuerpo de todo error HTTP (lo arma FiltroErrores): nunca trae trazas ni SQL. */
export const esquemaErrorApi = z
  .object({
    estado: z.int().min(400).max(599),
    mensaje: z.string(),
  })
  .meta({ id: 'ErrorApi' });

export type CuerpoErrorApi = z.output<typeof esquemaErrorApi>;
