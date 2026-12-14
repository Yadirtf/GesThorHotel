import { z } from 'zod';

/** Cuerpo de todo error HTTP (lo arma FiltroErrores): nunca trae trazas ni SQL. */
export const esquemaErrorApi = z
  .object({
    estado: z.int().min(400).max(599),
    mensaje: z.string(),
    /** Código estable para que la app reaccione sin leer el mensaje (p. ej. registro.nit_registrado). */
    codigo: z.string().optional(),
    /** Mensaje por campo del cuerpo, con su ruta (p. ej. "empresa.nit"), para marcarlo en el formulario. */
    campos: z.record(z.string(), z.string()).optional(),
  })
  .meta({ id: 'ErrorApi' });

export type CuerpoErrorApi = z.output<typeof esquemaErrorApi>;
