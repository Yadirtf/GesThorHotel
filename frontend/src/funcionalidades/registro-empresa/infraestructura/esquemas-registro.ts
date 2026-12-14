import type { RutaPost } from '@/compartido/infraestructura/http/contrato-api';
import { z } from 'zod';

import { esCampoRegistro, type ErroresCampos } from '../dominio/formulario-registro';

export const RUTA_REGISTRO = '/api/v1/empresas/registro' satisfies RutaPost;

/** Respuesta 201 según el contrato (RegistroEmpresaCreado). */
export const esquemaRegistroCreado = z.object({ empresaId: z.uuid(), sedeId: z.uuid() });

const MAXIMO_MENSAJE = 300;

/** Cuerpo de error de la API (ErrorApi). Se valida porque llega sin validar del cliente HTTP. */
export const esquemaErrorApi = z.object({
  estado: z.number(),
  mensaje: z.string(),
  codigo: z.string().optional(),
  campos: z.record(z.string(), z.string()).optional(),
});

export type ErrorApi = z.output<typeof esquemaErrorApi>;

/**
 * Solo los campos que el formulario conoce, con mensajes de largo acotado. Un campo desconocido se
 * descarta: nunca se pinta texto de la API fuera de su campo.
 */
export function camposConocidos(campos: ErrorApi['campos']): ErroresCampos {
  const conocidos: ErroresCampos = {};
  for (const [campo, mensaje] of Object.entries(campos ?? {})) {
    if (esCampoRegistro(campo) && mensaje.trim() !== '') {
      conocidos[campo] = mensaje.slice(0, MAXIMO_MENSAJE);
    }
  }
  return conocidos;
}
