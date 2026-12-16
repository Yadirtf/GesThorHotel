import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorInvitacion } from '../dominio/invitacion';

const AVISOS = new Set([
  'invitacion.ya_miembro',
  'invitacion.sin_verificar',
  'sesion.bloqueada',
  'sesion.sin_acceso',
]);

export function traducirErrorInvitacion(error: ErrorHttp): ErrorInvitacion {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 410) return { tipo: 'invalida' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  if (!analisis.success) {
    return error.estado === 429
      ? { tipo: 'aviso', mensaje: 'Hiciste muchos intentos seguidos. Espera un minuto.' }
      : { tipo: 'inesperado' };
  }
  const { codigo = '', mensaje } = analisis.data;
  if (codigo === 'sesion.credenciales_invalidas') return { tipo: 'credenciales' };
  if (codigo === 'sesion.verificacion_requerida') return { tipo: 'verificacion' };
  if (codigo.startsWith('contrasena.')) return { tipo: 'datos', campo: 'contrasena', mensaje };
  if (codigo === 'nombre.invalido') return { tipo: 'datos', campo: 'nombre', mensaje };
  if (AVISOS.has(codigo) || error.estado === 429) return { tipo: 'aviso', mensaje };
  return { tipo: 'inesperado' };
}
