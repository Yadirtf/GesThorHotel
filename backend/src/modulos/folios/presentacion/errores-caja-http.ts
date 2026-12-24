import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import { type CodigoErrorCaja, type ErrorCaja, errorCaja } from '../dominio/errores-caja';

const { BAD_REQUEST, CONFLICT, NOT_FOUND } = HttpStatus;

/** Estado HTTP y campo que se marca. */
const RESPUESTAS: Readonly<Record<CodigoErrorCaja, readonly [HttpStatus, campo?: string]>> = {
  'caja.base_invalida': [BAD_REQUEST, 'base'],
  'caja.ya_abierta': [CONFLICT],
  'caja.id_en_uso': [CONFLICT],
  'caja.no_encontrada': [NOT_FOUND],
  'caja.ya_cerrada': [CONFLICT],
  'caja.conteo_invalido': [BAD_REQUEST, 'contado'],
  'caja.motivo_invalido': [BAD_REQUEST, 'diferencias'],
};

export function valorDeCaja<T>(resultado: Resultado<T, ErrorCaja>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  const [estado, campo] = RESPUESTAS[codigo];
  throw new ExcepcionPublica(estado, mensaje, {
    codigo,
    ...(campo ? { campos: { [campo]: mensaje } } : {}),
  });
}

export const cajaNoEncontrada = (): never =>
  valorDeCaja({ ok: false, error: errorCaja('caja.no_encontrada') });
