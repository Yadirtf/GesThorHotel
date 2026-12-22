import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorDispositivos } from '../dominio/dispositivo';

export function traducirErrorDispositivos(error: ErrorHttp): ErrorDispositivos {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const cuerpo = analisis.success ? analisis.data : null;
  const mensaje = cuerpo?.mensaje ?? '';
  switch (cuerpo?.codigo) {
    case 'dispositivo.nombre_invalido':
    case 'dispositivo.nombre_repetido':
      return { tipo: 'nombre', mensaje };
    case 'dispositivo.tope':
      return { tipo: 'rechazado', mensaje };
    default:
  }
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  if (error.estado === 404) return { tipo: 'no-encontrado' };
  return { tipo: 'inesperado' };
}
