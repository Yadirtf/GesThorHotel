import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import { type ErrorLimpieza, errorLimpieza } from '../dominio/errores-limpieza';

const comoHttp = ({ codigo, mensaje }: ErrorLimpieza) =>
  new ExcepcionPublica(
    codigo === 'limpieza.tarea_no_encontrada' ? HttpStatus.NOT_FOUND : HttpStatus.CONFLICT,
    mensaje,
    { codigo },
  );

export const tareaInexistente = () => comoHttp(errorLimpieza('limpieza.tarea_no_encontrada'));

export function valorDe<T>(resultado: Resultado<T, ErrorLimpieza>): T {
  if (resultado.ok) return resultado.valor;
  throw comoHttp(resultado.error);
}

export const respuestaError = (description: string) => ({
  description,
  standardSchema: esquemaErrorApi,
});
