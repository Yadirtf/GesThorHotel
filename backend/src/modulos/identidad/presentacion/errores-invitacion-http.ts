import { HttpStatus } from '@nestjs/common';
import type { ErrorDominio } from '@gesthor/dominio';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { ErrorSesion } from '../aplicacion/errores-sesion';
import { excepcionDeSesion } from './errores-sesion-http';

const ESTADOS: Readonly<Record<string, number>> = {
  'invitacion.invalida': HttpStatus.GONE,
  'invitacion.ya_miembro': HttpStatus.CONFLICT,
  'invitacion.sin_verificar': HttpStatus.FORBIDDEN,
  'nombre.invalido': HttpStatus.UNPROCESSABLE_ENTITY,
  'contrasena.corta': HttpStatus.UNPROCESSABLE_ENTITY,
  'contrasena.larga': HttpStatus.UNPROCESSABLE_ENTITY,
  'contrasena.comun': HttpStatus.UNPROCESSABLE_ENTITY,
  'contrasena.igual_al_correo': HttpStatus.UNPROCESSABLE_ENTITY,
};

const esDeSesion = (error: ErrorDominio<string>): error is ErrorSesion =>
  error.codigo.startsWith('sesion.') && !(error.codigo in ESTADOS);

/** Error al ver o aceptar una invitación → respuesta HTTP; los de credencial, como en POST /sesion. */
export function excepcionDeInvitacion(error: ErrorDominio<string>): ExcepcionPublica {
  if (esDeSesion(error)) return excepcionDeSesion(error);
  return new ExcepcionPublica(ESTADOS[error.codigo] ?? HttpStatus.BAD_REQUEST, error.mensaje, {
    codigo: error.codigo,
  });
}
