import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import {
  MAXIMO_CAMAS,
  MAXIMO_CAPACIDAD,
  MAXIMO_HABITACIONES,
  MAXIMO_LOTE,
  MAXIMO_PISOS,
  MAXIMO_TIPOS,
} from './inventario';

const MENSAJES = {
  'piso.nombre_invalido': 'Escribe el nombre del piso, hasta 40 caracteres',
  'piso.nombre_repetido': 'Ya hay un piso con ese nombre',
  'piso.tope_alcanzado': `Esta sede ya tiene ${MAXIMO_PISOS} pisos, el máximo`,
  'piso.id_en_uso': 'Este piso ya se creó con otros datos. Recarga la página para verlo',
  'piso.no_encontrado': 'Ese piso no existe en esta sede',
  'piso.con_habitaciones': 'Para eliminar el piso, primero pasa sus habitaciones a otro',
  'tipo_habitacion.nombre_invalido': 'Escribe el nombre del tipo, entre 2 y 60 caracteres',
  'tipo_habitacion.capacidad_invalida': `Escribe cuántas personas caben, entre 1 y ${MAXIMO_CAPACIDAD}`,
  'tipo_habitacion.camas_invalidas': `Agrega entre 1 y ${MAXIMO_CAMAS} camas, hasta 10 de cada clase`,
  'tipo_habitacion.nombre_repetido': 'Ya tienes un tipo con ese nombre',
  'tipo_habitacion.tope_alcanzado': `Esta sede ya tiene ${MAXIMO_TIPOS} tipos de habitación, el máximo`,
  'tipo_habitacion.id_en_uso': 'Este tipo ya se creó con otros datos. Recarga la página para verlo',
  'tipo_habitacion.no_encontrado': 'Ese tipo no existe en esta sede',
  'tipo_habitacion.con_habitaciones':
    'Hay habitaciones de este tipo. Cámbialas de tipo antes de eliminarlo',
  'tipo_habitacion.con_reservas':
    'Este tipo ya tiene reservas o se apartó para un grupo: no se puede eliminar',
  'habitacion.numero_invalido':
    'Escribe el número con letras, números, espacios o guiones, hasta 20 caracteres',
  'habitacion.numero_repetido': 'Ya hay una habitación con ese número en esta sede',
  'habitacion.tipo_invalido': 'Ese tipo ya no existe en esta sede. Elige otro',
  'habitacion.piso_invalido': 'Ese piso ya no existe en esta sede. Elige otro',
  'habitacion.lote_invalido': `Agrega entre 1 y ${MAXIMO_LOTE} habitaciones distintas por vez`,
  'habitacion.tope_alcanzado': `Una sede puede tener hasta ${MAXIMO_HABITACIONES} habitaciones. Escríbenos si necesitas más`,
  'habitacion.id_en_uso':
    'Estas habitaciones ya se crearon con otros datos. Recarga la página para verlas',
  'habitacion.no_encontrada': 'Esa habitación no existe en esta sede',
  'habitacion.inactiva': 'Esa habitación ya no está en el inventario',
  'habitacion.estado_sin_permiso': 'Tu rol no puede dejar la habitación en ese estado',
  'habitacion.estado_cambio':
    'Otra persona cambió el estado de esta habitación. Mira cómo quedó y decide de nuevo',
  'habitacion.con_reservas':
    'Esta habitación tiene reservas o está apartada desde hoy: todavía no se puede desactivar',
  'habitacion.apartada':
    'Está apartada para un grupo: confírmala o libérala antes de cambiarle el tipo',
  'habitacion.con_historia': 'Esta habitación ya tiene historia: desactívala en vez de eliminarla',
} as const;

export type CodigoErrorInventario = keyof typeof MENSAJES;

export interface ErrorInventario extends ErrorDominio<CodigoErrorInventario> {
  /** Posiciones del lote que causan el error, para marcarlas todas de una vez. */
  readonly filas?: readonly number[];
}

export const errorInventario = (
  codigo: CodigoErrorInventario,
  filas?: readonly number[],
): ErrorInventario => ({
  ...errorDominio(codigo, MENSAJES[codigo]),
  ...(filas ? { filas } : {}),
});
