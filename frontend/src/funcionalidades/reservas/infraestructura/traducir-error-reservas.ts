import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorBuscar, ErrorReservas, Rechazo } from '../dominio/reserva';

const RECHAZOS: Readonly<Record<string, Rechazo>> = {
  'disponibilidad.agotada': 'agotada',
  'reserva.habitacion_ocupada': 'habitacion-ocupada',
  'reserva.precio_cambio': 'precio-cambio',
  'reserva.huesped_no_disponible': 'huesped-no-disponible',
  'reserva.compania_no_disponible': 'compania-no-disponible',
  'reserva.huesped_no_cubre_compania': 'falta-permiso-empresa',
  'reserva.id_en_uso': 'id-en-uso',
  'reserva.sede_inactiva': 'sede-inactiva',
  'reserva.estancia_minima': 'estancia-minima',
  'reserva.plan_no_disponible': 'plan-no-disponible',
  'estadia.sin_precio': 'sin-precio',
};

/**
 * Solo es un rechazo lo que la API decidió sobre este pedido (400, 403 y 409). En lo demás (sin internet, sesión por
 * renovar, demasiadas peticiones, falla nuestra) no se sabe si quedó: se vuelve a preguntar.
 */
export function traducirErrorReservas(error: ErrorHttp): ErrorReservas {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 403) return { tipo: 'rechazada', rechazo: 'sin-permiso' };
  if (error.estado !== 400 && error.estado !== 409) return { tipo: 'inesperado' };
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const rechazo = cuerpo.success ? RECHAZOS[cuerpo.data.codigo ?? ''] : undefined;
  return { tipo: 'rechazada', rechazo: rechazo ?? 'datos' };
}

const AL_BUSCAR: Readonly<Record<number, ErrorBuscar>> = {
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};
export function traducirErrorBuscar(error: ErrorHttp): ErrorBuscar {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  return (error.tipo === 'respuesta' && AL_BUSCAR[error.estado]) || 'inesperado';
}
