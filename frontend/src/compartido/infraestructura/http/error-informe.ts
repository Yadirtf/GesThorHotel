import type { ErrorInforme } from '../../dominio/informe';
import type { ErrorHttp } from './error-http';

const POR_ESTADO: Readonly<Record<number, ErrorInforme>> = {
  400: 'fechas',
  403: 'sin-permiso',
  404: 'no-encontrado',
  429: 'muy-seguido',
  503: 'ocupado',
};

/** El servidor hace esperar turno casi tanto como la app espera la respuesta: que se agote el tiempo es lo mismo que un 503. */
export function aErrorInforme(error: ErrorHttp): ErrorInforme {
  if (error.tipo === 'red') return 'sin-conexion';
  if (error.tipo === 'tiempo-agotado') return 'ocupado';
  return error.tipo === 'respuesta' ? (POR_ESTADO[error.estado] ?? 'inesperado') : 'inesperado';
}
