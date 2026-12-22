import { HttpStatus } from '@nestjs/common';
import type { Resultado } from '@gesthor/dominio';
import type { Response } from 'express';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorPin, ErrorPin } from '../aplicacion/errores-pin';
import type { ErrorPinInvalido } from '../dominio/pin';

/** Nunca 401 en los de «Tu PIN»: con 401 la app cerraría una sesión que sigue sirviendo. */
const ESTADOS: Readonly<Record<CodigoErrorPin, number>> = {
  'pin.incorrecto': HttpStatus.UNAUTHORIZED,
  'pin.bloqueado': HttpStatus.FORBIDDEN,
  'pin.dispositivo_bloqueado': HttpStatus.TOO_MANY_REQUESTS,
  'pin.sin_dispositivo': HttpStatus.CONFLICT,
  'pin.invalido': HttpStatus.BAD_REQUEST,
  'pin.no_disponible': HttpStatus.CONFLICT,
  'pin.contrasena_invalida': HttpStatus.FORBIDDEN,
  'pin.espera': HttpStatus.TOO_MANY_REQUESTS,
  'pin.no_configurado': HttpStatus.SERVICE_UNAVAILABLE,
};
const CAMPO: Partial<Record<CodigoErrorPin, string>> = {
  'pin.invalido': 'pin',
  'pin.contrasena_invalida': 'contrasena',
};

/** Éxito, o la respuesta HTTP del error con su código estable (y Retry-After si hay que esperar). */
export function exigirPin<T>(r: Resultado<T, ErrorPin | ErrorPinInvalido>, respuesta: Response): T {
  if (r.ok) return r.valor;
  const { codigo, mensaje, segundos }: ErrorPin = r.error;
  if (segundos !== undefined) respuesta.setHeader('Retry-After', String(segundos));
  const campo = CAMPO[codigo];
  throw new ExcepcionPublica(ESTADOS[codigo], mensaje, {
    codigo,
    ...(campo ? { campos: { [campo]: mensaje } } : {}),
  });
}
