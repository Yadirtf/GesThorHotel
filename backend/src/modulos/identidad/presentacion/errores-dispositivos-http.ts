import { HttpStatus } from '@nestjs/common';
import type { Resultado } from '@gesthor/dominio';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type CodigoErrorDispositivo,
  type ErrorDispositivo,
  erroresDispositivo,
} from '../dominio/dispositivo-inscrito';

const ESTADOS: Readonly<Record<CodigoErrorDispositivo, number>> = {
  'dispositivo.nombre_invalido': HttpStatus.BAD_REQUEST,
  'dispositivo.nombre_repetido': HttpStatus.CONFLICT,
  'dispositivo.tope': HttpStatus.CONFLICT,
  'dispositivo.sin_permiso': HttpStatus.FORBIDDEN,
  'dispositivo.no_encontrado': HttpStatus.NOT_FOUND,
};
const DEL_NOMBRE: readonly CodigoErrorDispositivo[] = [
  'dispositivo.nombre_invalido',
  'dispositivo.nombre_repetido',
];

function excepcionDeDispositivo({ codigo, mensaje }: ErrorDispositivo): ExcepcionPublica {
  const campos = DEL_NOMBRE.includes(codigo) ? { campos: { nombre: mensaje } } : {};
  return new ExcepcionPublica(ESTADOS[codigo], mensaje, { codigo, ...campos });
}

export const dispositivoInexistente = (): ExcepcionPublica =>
  excepcionDeDispositivo(erroresDispositivo.noEncontrado());

/** Éxito, o la respuesta HTTP del error con su código estable. */
export function exigirDispositivo<T>(r: Resultado<T, ErrorDispositivo>): T {
  if (r.ok) return r.valor;
  throw excepcionDeDispositivo(r.error);
}
