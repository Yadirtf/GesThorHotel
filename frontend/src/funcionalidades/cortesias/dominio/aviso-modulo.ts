import { CATALOGO_VIGENTE, type CodigoModulo } from '@gesthor/catalogo';
import { type Fecha, fechaEn, type Resultado } from '@gesthor/dominio';

/** Una prueba o un regalo del hotel que termina pronto o acaba de terminar. */
export interface AvisoModulo {
  readonly sedeId: string;
  readonly modulo: CodigoModulo;
  readonly origen: 'prueba' | 'regalo';
  readonly tipo: 'por-vencer' | 'vencido';
  /** El último día que sirve, completo. */
  readonly ultimoDia: Fecha;
}

/** Por qué no se pudo leer no importa: Inicio sirve igual sin el aviso. */
export type RespuestaAvisos = Promise<Resultado<readonly AvisoModulo[], 'sin-avisos'>>;

const ZONA = 'America/Bogota';
export const hoyEnColombia = (): Fecha => fechaEn(new Date(), ZONA);
/** Vence a medianoche: el último día que sirve es el anterior. */
export const ultimoDiaAntesDe = (venceEn: string): Fecha =>
  fechaEn(new Date(Date.parse(venceEn) - 1), ZONA);

export const nombreModulo = (codigo: CodigoModulo): string =>
  CATALOGO_VIGENTE.buscar(codigo)?.nombre ?? codigo;
