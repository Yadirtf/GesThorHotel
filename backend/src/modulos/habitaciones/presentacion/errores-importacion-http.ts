import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type CodigoErrorImportacion,
  type ErrorImportacion,
  errorImportacion,
  mensajeDeFallo,
} from '../dominio/errores-importacion';

const ESTADOS: Readonly<Record<CodigoErrorImportacion, HttpStatus>> = {
  'importacion.filas_invalidas': HttpStatus.BAD_REQUEST,
  'importacion.nada_por_crear': HttpStatus.CONFLICT,
  'importacion.en_curso': HttpStatus.CONFLICT,
  'importacion.id_en_uso': HttpStatus.CONFLICT,
  'importacion.inventario_choca': HttpStatus.CONFLICT,
  'importacion.no_encontrada': HttpStatus.NOT_FOUND,
};

/** Marca cada celda por corregir: `filas.11.numero`. Lo que es de todo el archivo va en `filas`. */
function excepcionDe({ codigo, mensaje, fallos }: ErrorImportacion): ExcepcionPublica {
  const campos = fallos?.map((f) => [
    f.fila === null ? 'filas' : `filas.${f.fila}.${f.campo ?? 'numero'}`,
    mensajeDeFallo(f.codigo),
  ]);
  return new ExcepcionPublica(ESTADOS[codigo], mensaje, {
    codigo,
    ...(campos ? { campos: Object.fromEntries(campos) as Record<string, string> } : {}),
  });
}

export function valorDeImportacion<T>(resultado: Resultado<T, ErrorImportacion>): T {
  if (!resultado.ok) throw excepcionDe(resultado.error);
  return resultado.valor;
}

/** Un id que no es uuid responde lo mismo que uno ajeno. */
export const importacionInexistente = (): ExcepcionPublica =>
  excepcionDe(errorImportacion('importacion.no_encontrada'));
