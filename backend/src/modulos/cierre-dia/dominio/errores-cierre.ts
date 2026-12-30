import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'cierre.nada_por_cerrar': 'Ese día todavía no termina. Se puede cerrar desde las 5:00 a. m.',
  'cierre.ya_cerrado': 'Otra persona ya cerró ese día. Mira cómo quedó',
  'cierre.cambio': 'Algo cambió mientras tanto y no se cerró nada. Revisa de nuevo',
} as const;

export type CodigoErrorCierre = keyof typeof MENSAJES;
export type ErrorCierre = ErrorDominio<CodigoErrorCierre>;

export const errorCierre = (codigo: CodigoErrorCierre): ErrorCierre =>
  errorDominio(codigo, MENSAJES[codigo]);
