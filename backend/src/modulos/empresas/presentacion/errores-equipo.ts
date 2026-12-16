import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorEquipo, ErrorEquipo } from '../dominio/equipo';
import type { CodigoErrorInvitacion, ErrorInvitacion } from '../dominio/invitacion';

const ESTADOS: Readonly<Record<CodigoErrorEquipo | CodigoErrorInvitacion, HttpStatus>> = {
  'equipo.a_si_mismo': HttpStatus.FORBIDDEN,
  'equipo.fuera_de_alcance': HttpStatus.FORBIDDEN,
  'equipo.rol_no_permitido': HttpStatus.FORBIDDEN,
  'equipo.ultimo_dueno': HttpStatus.UNPROCESSABLE_ENTITY,
  'equipo.reactivar_solo_dueno': HttpStatus.FORBIDDEN,
  'equipo.es_dueno': HttpStatus.CONFLICT,
  'equipo.sede_invalida': HttpStatus.BAD_REQUEST,
  'equipo.sedes_repetidas': HttpStatus.BAD_REQUEST,
  'equipo.miembro_inexistente': HttpStatus.NOT_FOUND,
  'invitaciones.tope': HttpStatus.CONFLICT,
  'invitaciones.reenvios': HttpStatus.CONFLICT,
  'invitaciones.sin_roles': HttpStatus.BAD_REQUEST,
  'invitaciones.no_pendiente': HttpStatus.CONFLICT,
  'invitaciones.inexistente': HttpStatus.NOT_FOUND,
};

export const excepcionDeEquipo = (error: ErrorEquipo | ErrorInvitacion): ExcepcionPublica =>
  new ExcepcionPublica(ESTADOS[error.codigo], error.mensaje, { codigo: error.codigo });

/** Un id de miembro que no es uuid no puede existir: mismo 404 que uno ajeno, sin llegar a la base. */
export const miembroInexistente = (): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.NOT_FOUND, 'Esa persona no está en tu equipo', {
    codigo: 'equipo.miembro_inexistente',
  });

export const invitacionInexistente = (): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.NOT_FOUND, 'Esa invitación no existe', {
    codigo: 'invitaciones.inexistente',
  });
