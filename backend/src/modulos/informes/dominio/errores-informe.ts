import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'informes.fechas_invalidas': 'Elige dos fechas válidas, la primera antes que la última',
  'informes.periodo_largo': 'Elige un año como máximo',
} as const;

export type CodigoErrorInforme = keyof typeof MENSAJES;
export type ErrorInforme = ErrorDominio<CodigoErrorInforme>;

export const errorInforme = (codigo: CodigoErrorInforme): ErrorInforme =>
  errorDominio(codigo, MENSAJES[codigo]);
