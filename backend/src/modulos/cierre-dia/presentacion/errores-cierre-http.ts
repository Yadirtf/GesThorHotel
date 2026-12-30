import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { ErrorCierre } from '../dominio/errores-cierre';

export function valorDe<T>(resultado: Resultado<T, ErrorCierre>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  throw new ExcepcionPublica(HttpStatus.CONFLICT, mensaje, { codigo });
}
