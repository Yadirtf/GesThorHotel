import { z } from 'zod';

/** El grupo al que pertenece una reserva, como se dice en pantalla (#93). */
export const esquemaGrupoDeReserva = z.object({
  grupoId: z.uuid(),
  numero: z.int().min(1).describe('Para nombrarlo si no hay responsable que mostrar'),
  responsable: z
    .string()
    .nullable()
    .describe('null: no autorizó sus datos, o retiró el permiso y ya se fueron o se canceló'),
});
