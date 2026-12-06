import { z } from 'zod';

import type { EstadoServicio } from '../dominio/estado-servicio';

/** Contrato de GET /api/v1/salud. Cualquier desviación se trata como respuesta inválida. */
export const esquemaRespuestaSalud = z.object({
  estado: z.enum(['ok', 'degradado']),
  version: z.string().min(1),
  dependencias: z.array(
    z.object({
      nombre: z.string().min(1),
      estado: z.enum(['ok', 'caido', 'no-configurado']),
    }),
  ),
  fecha: z.iso.datetime({ offset: true }),
});

export function aEstadoServicio(datos: z.infer<typeof esquemaRespuestaSalud>): EstadoServicio {
  return { ...datos, fecha: new Date(datos.fecha) };
}
