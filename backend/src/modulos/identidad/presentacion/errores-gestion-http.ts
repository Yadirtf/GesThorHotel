import { HttpStatus } from '@nestjs/common';
import type { Resultado } from '@gesthor/dominio';
import type { Response } from 'express';
import type { SesionDePeticion } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type CodigoErrorGestion,
  type ErrorGestion,
  erroresGestion,
} from '../aplicacion/errores-gestion';

/** Nunca 401: con 401 la app renovaría o cerraría una sesión que sigue sirviendo. */
const ESTADOS: Readonly<Record<CodigoErrorGestion, number>> = {
  'cuenta.reautenticacion_invalida': HttpStatus.FORBIDDEN,
  'cuenta.bloqueada': HttpStatus.TOO_MANY_REQUESTS,
  'cuenta.sin_verificacion': HttpStatus.CONFLICT,
  'cuenta.cambio_vencido': HttpStatus.GONE,
  'cuenta.codigo_invalido': HttpStatus.UNPROCESSABLE_ENTITY,
  'cuenta.no_configurada': HttpStatus.SERVICE_UNAVAILABLE,
  'cuenta.requiere_contrasena': HttpStatus.FORBIDDEN,
  'equipo.sin_permiso': HttpStatus.FORBIDDEN,
  'equipo.miembro_no_encontrado': HttpStatus.NOT_FOUND,
  'equipo.a_si_mismo': HttpStatus.CONFLICT,
  'equipo.cuenta_compartida': HttpStatus.CONFLICT,
  'equipo.sin_verificacion': HttpStatus.CONFLICT,
  'consola.solo_operador': HttpStatus.FORBIDDEN,
  'consola.hotel_inexistente': HttpStatus.NOT_FOUND,
  'soporte.motivo_invalido': HttpStatus.BAD_REQUEST,
};

/** Error de gestionar la verificación → respuesta HTTP con su código estable. */
export function excepcionDeGestion(error: ErrorGestion): ExcepcionPublica {
  return new ExcepcionPublica(ESTADOS[error.codigo], error.mensaje, { codigo: error.codigo });
}

/** Éxito o la excepción HTTP del error (con Retry-After si hay que esperar). */
export function exigir<T>(r: Resultado<T, ErrorGestion>, respuesta: Response): T {
  if (r.ok) return r.valor;
  if (r.error.segundos) respuesta.setHeader('Retry-After', String(r.error.segundos));
  throw excepcionDeGestion(r.error);
}

/** Quién actúa, sacado del token (nunca del cuerpo). */
export const ctxDe = ({ cuentaId, empresaId, sesionId }: SesionDePeticion) => ({
  cuentaId,
  empresaId,
  sesionId,
});

/**
 * Quién actúa, para algo que cambia la verificación: una sesión de PIN (equipo compartido de recepción) no
 * puede, ni siquiera intentarlo, porque cada intento cuenta en el freno de la cuenta.
 */
export function ctxConContrasena(sesion: SesionDePeticion) {
  if (sesion.metodo === 'pin') throw excepcionDeGestion(erroresGestion.requiereContrasena());
  return ctxDe(sesion);
}
