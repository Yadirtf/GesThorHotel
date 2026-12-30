import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'consola.solo_operador': 'Solo quien administra GesThorHotel puede hacer esto',
  'consola.nit_invalido': 'Escribe el NIT, solo números',
  'consola.hotel_no_encontrado': 'Ningún hotel se ha registrado con ese NIT',
  'consola.hotel_inexistente': 'Ese hotel no existe',
  'consola.sede_no_encontrada': 'Esa sede no existe en el hotel o está desactivada',
} as const;

export type CodigoErrorConsola = keyof typeof MENSAJES;
export type ErrorConsola = ErrorDominio<CodigoErrorConsola>;

export const errorConsola = (codigo: CodigoErrorConsola): ErrorConsola =>
  errorDominio(codigo, MENSAJES[codigo]);
