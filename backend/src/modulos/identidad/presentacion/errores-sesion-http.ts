import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorSesion, ErrorSesion } from '../aplicacion/errores-sesion';

const ESTADOS: Readonly<Record<CodigoErrorSesion, number>> = {
  'sesion.credenciales_invalidas': HttpStatus.UNAUTHORIZED,
  'sesion.invalida': HttpStatus.UNAUTHORIZED,
  'sesion.bloqueada': HttpStatus.TOO_MANY_REQUESTS,
  'sesion.sin_acceso': HttpStatus.FORBIDDEN,
  'sesion.elegir_empresa': HttpStatus.CONFLICT,
  'sesion.reintentar': HttpStatus.CONFLICT,
  'sesion.no_configurada': HttpStatus.SERVICE_UNAVAILABLE,
};

/** Error de sesión → respuesta HTTP con su código estable. */
export function excepcionDeSesion(error: ErrorSesion): ExcepcionPublica {
  return new ExcepcionPublica(ESTADOS[error.codigo], error.mensaje, { codigo: error.codigo });
}
