import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import type { ErrorInforme } from '../../dominio/periodo-de-informe';
import { ExcepcionPublica } from './excepcion-publica';

/** Lo único que puede fallar al pedir un informe son sus fechas. */
export function valorDeInforme<T>(resultado: Resultado<T, ErrorInforme>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  throw new ExcepcionPublica(HttpStatus.BAD_REQUEST, mensaje, { codigo });
}
