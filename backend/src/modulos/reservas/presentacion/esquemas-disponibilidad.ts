import { z } from 'zod';

const fecha = z.string('Elige la fecha').max(10, 'Elige una fecha válida');

export const esquemaNoches = z.strictObject({ entrada: fecha, salida: fecha });
export type ConsultaNoches = z.output<typeof esquemaNoches>;

export const esquemaDisponibilidad = z
  .object({
    tipos: z.array(
      z.object({ tipoId: z.uuid(), nombre: z.string(), libres: z.number().int().min(0) }),
    ),
  })
  .meta({ id: 'Disponibilidad' });
export type RespuestaDisponibilidad = z.output<typeof esquemaDisponibilidad>;
