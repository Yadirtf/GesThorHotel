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
  'tarifa.una_no_menor': { estado: HttpStatus.BAD_REQUEST },
  'tarifa.una_repetida': { estado: HttpStatus.BAD_REQUEST },
  'tarifa.incluidas_invalidas': { estado: HttpStatus.BAD_REQUEST },
  'tarifa.personas_vacias': { estado: HttpStatus.BAD_REQUEST },
  'tarifa.cobra_por_personas': { estado: HttpStatus.CONFLICT },
  'temporada.nombre_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['nombre'] },
  'temporada.fechas_invalidas': { estado: HttpStatus.BAD_REQUEST, campos: ['desde', 'hasta'] },
  'temporada.estancia_invalida': { estado: HttpStatus.BAD_REQUEST, campos: ['estanciaMinima'] },
  'temporada.vacia': { estado: HttpStatus.BAD_REQUEST, campos: ['precios'] },
  'temporada.cruzada': { estado: HttpStatus.CONFLICT, campos: ['desde', 'hasta'] },
  'temporada.tope_alcanzado': { estado: HttpStatus.CONFLICT },
  'temporada.id_en_uso': { estado: HttpStatus.CONFLICT },
  'temporada.no_encontrada': { estado: HttpStatus.NOT_FOUND },
  'plan.nombre_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['nombre'] },
  'plan.nombre_en_uso': { estado: HttpStatus.CONFLICT, campos: ['nombre'] },
  'plan.nombre_confuso': { estado: HttpStatus.BAD_REQUEST, campos: ['noReembolsable'] },
  'plan.sin_ajuste': { estado: HttpStatus.BAD_REQUEST, campos: ['suplemento', 'descuento'] },
  'plan.suplemento_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['suplemento'] },
  'plan.descuento_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['descuento'] },
  'plan.tope_alcanzado': { estado: HttpStatus.CONFLICT },
  'plan.id_en_uso': { estado: HttpStatus.CONFLICT },
  'plan.tope_convenios': { estado: HttpStatus.CONFLICT },
  'plan.no_encontrado': { estado: HttpStatus.NOT_FOUND },
  'convenio.plan_no_disponible': { estado: HttpStatus.CONFLICT },
  'convenio.compania_no_disponible': { estado: HttpStatus.NOT_FOUND },
};

function excepcionDeTarifas(error: ErrorTarifas): ExcepcionPublica {
  const { estado, campos = [] } = RESPUESTAS[error.codigo];
  const marcados = error.campos?.map((ruta) => `precios.${ruta}`) ?? campos;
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

export const planInexistente = (): ExcepcionPublica =>
  excepcionDeTarifas(errorTarifas('plan.no_encontrado'));

export const companiaInexistente = (): ExcepcionPublica =>
  excepcionDeTarifas(errorTarifas('convenio.compania_no_disponible'));

export const respuestaError = (description: string) => ({
  description,
  standardSchema: esquemaErrorApi,
});
