import type { RutaPost } from '@/compartido/infraestructura/http/contrato-api';
import type { ErrorApi } from '@/compartido/infraestructura/http/error-api';
import { z } from 'zod';

import { esCampoRegistro, type ErroresCampos } from '../dominio/formulario-registro';

export const RUTA_REGISTRO = '/api/v1/empresas/registro' satisfies RutaPost;

/** Respuesta 201 según el contrato (RegistroEmpresaCreado). */
export const esquemaRegistroCreado = z.object({ empresaId: z.uuid(), sedeId: z.uuid() });

const MAXIMO_MENSAJE = 300;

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
