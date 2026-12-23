import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorCobro, ErrorCobro } from '../dominio/errores-cobro';

const ESTADOS: Readonly<Record<CodigoErrorCobro, HttpStatus>> = {
  'cobro.cerrado': HttpStatus.CONFLICT,
  'orden.plan_invalido': HttpStatus.BAD_REQUEST,
  'orden.oferta_cambio': HttpStatus.CONFLICT,
  'orden.id_en_uso': HttpStatus.CONFLICT,
  'orden.sedes_distintas': HttpStatus.CONFLICT,
  'orden.plan_vigente': HttpStatus.CONFLICT,
  'orden.no_encontrada': HttpStatus.NOT_FOUND,
  'orden.cerrada': HttpStatus.CONFLICT,
  'pago.en_proceso': HttpStatus.CONFLICT,
  'pago.de_otra_orden': HttpStatus.CONFLICT,
};

export function valorDe<T>(resultado: Resultado<T, ErrorCobro>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  throw new ExcepcionPublica(ESTADOS[codigo], mensaje, { codigo });
}
