import {
  diasEntre,
  type ErrorDominio,
  errorDominio,
  exito,
  fallo,
  type Fecha,
  leerFecha,
  type Resultado,
  sumarDias,
} from '@gesthor/dominio';

/** Lo más largo que se consulta de una vez: un trimestre. */
export const MAXIMO_DIAS = 92;
/** Colombia no cambia de hora: el día empieza a las 05:00 UTC todo el año. */
const INICIO_DEL_DIA = 'T00:00:00.000-05:00';
export const PRIMERA_FECHA = '2020-01-01';
export const ULTIMA_FECHA = '2100-12-31';

const MENSAJES = {
  'auditoria.fechas_invalidas': 'La fecha final debe ser igual o posterior a la inicial',
  'auditoria.periodo_largo': `Elige hasta ${MAXIMO_DIAS} días`,
} as const;
export type CodigoErrorPeriodo = keyof typeof MENSAJES;
export type ErrorPeriodo = ErrorDominio<CodigoErrorPeriodo>;

/** Desde el primer instante de `desde` hasta antes del día siguiente a `hasta`. */
export interface Periodo {
  readonly inicio: Date;
  readonly fin: Date;
}

/** Los dos días van incluidos, en la hora de Colombia. */
export function leerPeriodo(pedido: {
  readonly desde: string;
  readonly hasta: string;
}): Resultado<Periodo, ErrorPeriodo> {
  const [desde, hasta] = [leerFecha(pedido.desde), leerFecha(pedido.hasta)];
  if (!desde || !hasta || desde < PRIMERA_FECHA || hasta > ULTIMA_FECHA || hasta < desde) {
    return error('auditoria.fechas_invalidas');
  }
  if (diasEntre(desde, hasta) >= MAXIMO_DIAS) return error('auditoria.periodo_largo');
  return exito({ inicio: inicioDe(desde), fin: inicioDe(sumarDias(hasta, 1)) });
}

const inicioDe = (dia: Fecha): Date => new Date(`${dia}${INICIO_DEL_DIA}`);
const error = (codigo: CodigoErrorPeriodo) => fallo(errorDominio(codigo, MENSAJES[codigo]));
