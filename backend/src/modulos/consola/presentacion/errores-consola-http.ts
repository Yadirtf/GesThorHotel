import type { ErrorDominio, Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorDerecho } from '../../suscripciones';
import type { CodigoErrorConsola } from '../dominio/errores-consola';

/** Los demás son un choque con lo que el hotel ya tiene o con lo que se puede dar hoy. */
const ESTADOS: Readonly<Record<string, HttpStatus>> = {
  'consola.solo_operador': HttpStatus.FORBIDDEN,
  'consola.nit_invalido': HttpStatus.BAD_REQUEST,
  'consola.hotel_no_encontrado': HttpStatus.NOT_FOUND,
  'consola.hotel_inexistente': HttpStatus.NOT_FOUND,
  'consola.sede_no_encontrada': HttpStatus.NOT_FOUND,
  'derecho.solo_operador': HttpStatus.FORBIDDEN,
  'derecho.sin_catalogo': HttpStatus.SERVICE_UNAVAILABLE,
  'derecho.sin_modulos': HttpStatus.BAD_REQUEST,
  'derecho.modulo_desconocido': HttpStatus.BAD_REQUEST,
  'derecho.nucleo_implicito': HttpStatus.BAD_REQUEST,
  'derecho.vigencia_invalida': HttpStatus.BAD_REQUEST,
  'derecho.dias_excedidos': HttpStatus.BAD_REQUEST,
  'derecho.motivo_invalido': HttpStatus.BAD_REQUEST,
} satisfies Partial<Record<CodigoErrorConsola | CodigoErrorDerecho, HttpStatus>>;

export function valorDe<T>(resultado: Resultado<T, ErrorDominio>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  throw new ExcepcionPublica(ESTADOS[codigo] ?? HttpStatus.CONFLICT, mensaje, { codigo });
}
