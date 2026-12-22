import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type CodigoErrorTarifas,
  type ErrorTarifas,
  errorTarifas,
} from '../dominio/errores-tarifas';

/** Estado HTTP y campos del cuerpo que se marcan. */
const RESPUESTAS: Readonly<
  Record<CodigoErrorTarifas, { readonly estado: HttpStatus; readonly campos?: readonly string[] }>
> = {
  'tarifa.precio_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['precios'] },
  'tarifa.precios_invalidos': { estado: HttpStatus.BAD_REQUEST, campos: ['precios'] },
  'tarifa.tipo_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['precios'] },
  'temporada.nombre_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['nombre'] },
  'temporada.fechas_invalidas': { estado: HttpStatus.BAD_REQUEST, campos: ['desde', 'hasta'] },
  'temporada.cruzada': { estado: HttpStatus.CONFLICT, campos: ['desde', 'hasta'] },
  'temporada.tope_alcanzado': { estado: HttpStatus.CONFLICT },
  'temporada.id_en_uso': { estado: HttpStatus.CONFLICT },
  'temporada.no_encontrada': { estado: HttpStatus.NOT_FOUND },
};

function excepcionDeTarifas(error: ErrorTarifas): ExcepcionPublica {
  const { estado, campos = [] } = RESPUESTAS[error.codigo];
  const marcados = error.filas?.map((i) => `precios.${i}.precio`) ?? campos;
  return new ExcepcionPublica(estado, error.mensaje, {
    codigo: error.codigo,
    ...(marcados.length > 0
      ? { campos: Object.fromEntries(marcados.map((ruta) => [ruta, error.mensaje])) }
      : {}),
  });
}

export function valorDe<T>(resultado: Resultado<T, ErrorTarifas>): T {
  if (!resultado.ok) throw excepcionDeTarifas(resultado.error);
  return resultado.valor;
}

/** Un id de la ruta que no es uuid responde lo mismo que uno ajeno. */
export const temporadaInexistente = (): ExcepcionPublica =>
  excepcionDeTarifas(errorTarifas('temporada.no_encontrada'));

export const respuestaError = (description: string) => ({
  description,
  standardSchema: esquemaErrorApi,
});
