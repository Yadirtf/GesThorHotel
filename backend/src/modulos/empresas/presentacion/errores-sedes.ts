import { lugarDeMunicipio } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorSede, ErrorSede, Sede } from '../dominio/sede';
import type { RespuestaSede } from './esquemas-sedes';

const ESTADOS: Readonly<Record<CodigoErrorSede, HttpStatus>> = {
  'sede.nombre_invalido': HttpStatus.BAD_REQUEST,
  'sede.municipio_invalido': HttpStatus.BAD_REQUEST,
  'sede.rnt_invalido': HttpStatus.BAD_REQUEST,
  'sede.nombre_repetido': HttpStatus.CONFLICT,
  'sede.rnt_repetido': HttpStatus.CONFLICT,
  'sede.tope_alcanzado': HttpStatus.CONFLICT,
  'sede.ultima_activa': HttpStatus.CONFLICT,
  'sede.con_reservas': HttpStatus.CONFLICT,
  'sede.con_cajas_abiertas': HttpStatus.CONFLICT,
  'sede.con_cuentas_por_cobrar': HttpStatus.CONFLICT,
  'sede.id_en_uso': HttpStatus.CONFLICT,
  'sede.no_encontrada': HttpStatus.NOT_FOUND,
  'sede.fuera_de_alcance': HttpStatus.FORBIDDEN,
  'sede.invitaciones_pendientes': HttpStatus.CONFLICT,
};

/** Campo del formulario que se marca, con la misma ruta del cuerpo. */
const CAMPOS: Partial<Readonly<Record<CodigoErrorSede, string>>> = {
  'sede.nombre_invalido': 'nombre',
  'sede.nombre_repetido': 'nombre',
  'sede.municipio_invalido': 'municipioCodigo',
  'sede.rnt_invalido': 'rnt',
  'sede.rnt_repetido': 'rnt',
};

export function excepcionDeSede(error: ErrorSede): ExcepcionPublica {
  const campo = CAMPOS[error.codigo];
  return new ExcepcionPublica(ESTADOS[error.codigo], error.mensaje, {
    codigo: error.codigo,
    ...(campo ? { campos: { [campo]: error.mensaje } } : {}),
  });
}

/** Un id de la ruta que no es uuid no puede existir: el mismo 404 que uno ajeno, sin llegar a la base. */
export const sedeInexistente = (): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.NOT_FOUND, 'Esa sede no existe en tu hotel', {
    codigo: 'sede.no_encontrada',
  });

export const respuestaSede = (sede: Sede): RespuestaSede => {
  const nombre = sede.municipioCodigo && lugarDeMunicipio(sede.municipioCodigo);
  return {
    sedeId: sede.sedeId,
    nombre: sede.nombre,
    municipio: sede.municipioCodigo && nombre ? { codigo: sede.municipioCodigo, nombre } : null,
    rnt: sede.rnt,
    estado: sede.estado,
  };
};
