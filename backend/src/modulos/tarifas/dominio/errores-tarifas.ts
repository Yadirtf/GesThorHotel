import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import {
  MAXIMO_CONVENIOS,
  MAXIMO_NOCHES,
  MAXIMO_PLANES,
  MAXIMO_TEMPORADAS,
  MAYOR_DESCUENTO,
  MAYOR_ESTANCIA_MINIMA,
  MENOR_ESTANCIA_MINIMA,
} from './tarifario';

const MENSAJES = {
  'tarifa.precio_invalido':
    'Escribe el precio completo en pesos, sin centavos: entre $ 1.000 y $ 100.000.000',
  'tarifa.precios_invalidos': 'Pon al menos un precio, uno solo por tipo de habitación',
  'tarifa.tipo_invalido':
    'Uno de esos tipos de habitación ya no existe en esta sede. Recarga la página',
  'tarifa.una_no_menor':
    'El precio para una sola persona debe ser menor. Si vale lo mismo, déjalo vacío',
  'tarifa.una_repetida': 'Ese precio ya es para una persona: deja vacío el de una sola',
  'tarifa.incluidas_invalidas': 'Elige cuántas personas cubre el precio, entre 1 y 19',
  'tarifa.personas_vacias': 'Pon el precio para una sola persona o el de cada persona adicional',
  'tarifa.cobra_por_personas':
    'Este tipo cobra según las personas. Recarga la página para cambiar su precio',
  'temporada.nombre_invalido': 'Escribe el nombre de la temporada, entre 2 y 60 caracteres',
  'temporada.fechas_invalidas': `Elige la primera y la última noche, en orden y hasta ${MAXIMO_NOCHES} noches`,
  'temporada.estancia_invalida': `Elige entre ${MENOR_ESTANCIA_MINIMA} y ${MAYOR_ESTANCIA_MINIMA} noches, o deja la temporada sin mínimo`,
  'temporada.vacia': 'Pon al menos un precio o elige una estancia mínima',
  'temporada.cruzada': 'Esas fechas se cruzan con otra temporada. Cada noche tiene un solo precio',
  'temporada.tope_alcanzado': `Esta sede ya tiene ${MAXIMO_TEMPORADAS} temporadas, el máximo. Elimina las que ya pasaron`,
  'temporada.id_en_uso': 'Esta temporada ya se creó con otros datos. Recarga la página para verla',
  'temporada.no_encontrada': 'Esa temporada no existe en esta sede',
  'plan.nombre_invalido': 'Escribe el nombre del plan, entre 2 y 40 caracteres',
  'plan.nombre_en_uso': 'Ya tienes un plan con ese nombre',
  'plan.nombre_confuso':
    'El nombre dice «No reembolsable». Márcalo como no reembolsable o cámbiale el nombre',
  'plan.sin_ajuste': 'Escribe cuánto suma por persona o cuánto descuenta',
  'plan.suplemento_invalido':
    'Escribe el valor completo en pesos, sin centavos: entre $ 1.000 y $ 1.000.000',
  'plan.descuento_invalido': `Escribe un número entre 1 y ${MAYOR_DESCUENTO}`,
  'plan.tope_alcanzado': `Esta sede ya tiene ${MAXIMO_PLANES} planes, el máximo. Archiva uno para crear otro`,
  'plan.tope_convenios': `Esta sede ya tiene ${MAXIMO_CONVENIOS} tarifas de convenio, el máximo. Archiva una para crear otra`,
  'plan.id_en_uso': 'Este plan ya se creó con otros datos. Recarga la página para verlo',
  'plan.no_encontrado': 'Ese plan no está activo en esta sede',
  'convenio.plan_no_disponible':
    'Esa tarifa de convenio ya no está activa en esta sede. Elige otra',
  'convenio.compania_no_disponible': 'Esa empresa no existe o está archivada',
} as const;

export type CodigoErrorTarifas = keyof typeof MENSAJES;

export interface ErrorTarifas extends ErrorDominio<CodigoErrorTarifas> {
  /** Rutas dentro de la lista de precios (`0.precio`), para marcarlas todas de una vez. */
  readonly campos?: readonly string[];
}

export const errorTarifas = (
  codigo: CodigoErrorTarifas,
  campos?: readonly string[],
): ErrorTarifas => ({
  ...errorDominio(codigo, MENSAJES[codigo]),
  ...(campos ? { campos } : {}),
});
