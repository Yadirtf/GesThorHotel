import { z } from 'zod';
import type { InformeSalud } from '../dominio/estado-salud';

/** Forma pública del informe de salud: es el contrato con el frontend (openapi.json). */
export const esquemaRespuestaSalud = z
  .object({
    estado: z.enum(['ok', 'degradado']),
    version: z.string(),
    dependencias: z.array(
      z.object({
        nombre: z.string(),
        estado: z.enum(['ok', 'caido', 'no-configurado']),
      }),
    ),
    fecha: z.iso.datetime(),
  })
  .meta({ id: 'RespuestaSalud' });

export type RespuestaSalud = z.output<typeof esquemaRespuestaSalud>;

export const esquemaRespuestaVivo = z
  .object({ estado: z.literal('ok') })
  .meta({ id: 'RespuestaVivo' });

export const aRespuestaSalud = (informe: InformeSalud): RespuestaSalud => ({
  estado: informe.estado,
  version: informe.version,
  dependencias: informe.dependencias.map(({ nombre, estado }) => ({ nombre, estado })),
  fecha: informe.fecha.toISOString(),
});
