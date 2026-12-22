import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

/** Un año largo: cubre a quien vive en el hotel sin dejar rangos sin sentido. */
export const MAXIMO_NOCHES = 366;
export const MAXIMO_DIAS_DE_ANTICIPACION = 730;

const MENSAJES = {
  'disponibilidad.fechas_invalidas': `Elige la entrada y la salida, en orden y hasta ${MAXIMO_NOCHES} noches`,
  'disponibilidad.entrada_pasada': 'Esa entrada ya pasó. Elige otra fecha',
  'disponibilidad.muy_lejana': 'Puedes reservar hasta con dos años de anticipación',
  'disponibilidad.agotada': 'No quedan habitaciones de ese tipo en esas fechas',
  'estadia.id_en_uso': 'Esta estadía ya se creó. Recarga la página para verla',
} as const;

export type CodigoErrorDisponibilidad = keyof typeof MENSAJES;
export type ErrorDisponibilidad = ErrorDominio<CodigoErrorDisponibilidad>;

export const errorDisponibilidad = (codigo: CodigoErrorDisponibilidad): ErrorDisponibilidad =>
  errorDominio(codigo, MENSAJES[codigo]);
