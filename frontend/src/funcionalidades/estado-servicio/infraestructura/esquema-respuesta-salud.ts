import type { RespuestaGet, RutaGet } from '@/compartido/infraestructura/http/contrato-api';
import { z } from 'zod';

import type { EstadoServicio } from '../dominio/estado-servicio';

export const RUTA_SALUD = '/api/v1/salud' satisfies RutaGet;

/** Cuerpo según el contrato generado desde el backend (el de 503 es el mismo, degradado). */
export type CuerpoSalud = RespuestaGet<typeof RUTA_SALUD>;

/**
 * Validación en tiempo de ejecución de GET /api/v1/salud: cualquier desviación se trata como respuesta
 * inválida. ClienteHttp.obtener exige que su tipo sea igual al del contrato (200); el 503 lo prueba
 * contrato-salud.test.ts.
 */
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

export function aEstadoServicio(datos: CuerpoSalud): EstadoServicio {
  return { ...datos, fecha: new Date(datos.fecha) };
}
