import { z } from 'zod';
import { ESTADOS_DEL_DIA } from '../dominio/estado-del-dia';

const estado = z.enum(ESTADOS_DEL_DIA, { error: 'Elige un estado' });

export const esquemaCambiarEstado = z.strictObject({ estado, estadoVisto: estado });
export type CuerpoCambiarEstado = z.infer<typeof esquemaCambiarEstado>;

export const esquemaTablero = z.object({
  pisos: z.array(z.object({ pisoId: z.uuid(), nombre: z.string() })),
  habitaciones: z.array(
    z.object({
      habitacionId: z.uuid(),
      numero: z.string(),
      pisoId: z.uuid().nullable(),
      estado: z.enum(ESTADOS_DEL_DIA),
    }),
  ),
});
export type RespuestaTablero = z.infer<typeof esquemaTablero>;
