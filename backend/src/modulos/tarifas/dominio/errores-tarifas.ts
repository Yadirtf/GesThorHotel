import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import { MAXIMO_NOCHES, MAXIMO_TEMPORADAS } from './tarifario';

const MENSAJES = {
  'tarifa.precio_invalido':
    'Escribe el precio completo en pesos, sin centavos: entre $ 1.000 y $ 100.000.000',
  'tarifa.precios_invalidos': 'Pon al menos un precio, uno solo por tipo de habitación',
  'tarifa.tipo_invalido':
    'Uno de esos tipos de habitación ya no existe en esta sede. Recarga la página',
  'temporada.nombre_invalido': 'Escribe el nombre de la temporada, entre 2 y 60 caracteres',
  'temporada.fechas_invalidas': `Elige la primera y la última noche, en orden y hasta ${MAXIMO_NOCHES} noches`,
  'temporada.cruzada': 'Esas fechas se cruzan con otra temporada. Cada noche tiene un solo precio',
  'temporada.tope_alcanzado': `Esta sede ya tiene ${MAXIMO_TEMPORADAS} temporadas, el máximo. Elimina las que ya pasaron`,
  'temporada.id_en_uso': 'Esta temporada ya se creó con otros datos. Recarga la página para verla',
  'temporada.no_encontrada': 'Esa temporada no existe en esta sede',
} as const;

export type CodigoErrorTarifas = keyof typeof MENSAJES;

export interface ErrorTarifas extends ErrorDominio<CodigoErrorTarifas> {
  /** Posiciones de los precios que causan el error, para marcarlos todos de una vez. */
  readonly filas?: readonly number[];
}

export const errorTarifas = (
  codigo: CodigoErrorTarifas,
  filas?: readonly number[],
): ErrorTarifas => ({
  ...errorDominio(codigo, MENSAJES[codigo]),
  ...(filas ? { filas } : {}),
});
