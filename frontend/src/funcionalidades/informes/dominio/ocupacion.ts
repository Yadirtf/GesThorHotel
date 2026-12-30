import type { Dinero, Fecha, Resultado } from '@gesthor/dominio';

import type { ErrorInforme } from '@/compartido/dominio/informe';

import type { Dias } from './periodo';

export interface Indicadores {
  /** Las disponibles, sumadas día a día. */
  readonly habitaciones: number;
  readonly vendidas: number;
  readonly ingreso: Dinero;
  /** Por ciento con un decimal, «62.4»; null sin habitaciones. */
  readonly ocupacion: string | null;
  /** null: no se vendió nada. No es cero. */
  readonly adr: Dinero | null;
  readonly revpar: Dinero | null;
}
/** `sin-datos`: antes de que el hotel usara el sistema. */
export type EstadoDia = 'cerrado' | 'sin-cerrar' | 'por-venir' | 'sin-datos';
export interface DiaDeOcupacion extends Indicadores {
  readonly fecha: Fecha;
  readonly estado: EstadoDia;
}
export interface InformeOcupacion {
  /** Días pasados cuya ocupación es un estimado. */
  readonly sinCerrar: number;
  readonly cumplido: Indicadores & { readonly sinLlegada: number };
  readonly porVenir: Indicadores;
  readonly cobrosPorCancelar: Dinero;
  readonly dias: readonly DiaDeOcupacion[];
}
export type RespuestaOcupacion = Promise<Resultado<InformeOcupacion, ErrorInforme>>;

const PASADOS: readonly EstadoDia[] = ['cerrado', 'sin-cerrar'];
export const yaPaso = ({ estado }: DiaDeOcupacion): boolean => PASADOS.includes(estado);

/** Del primero al último; null sin ninguno. */
export function tramoDe(dias: readonly DiaDeOcupacion[]): Dias | null {
  const [primero, ultimo] = [dias[0], dias.at(-1)];
  return primero && ultimo ? { desde: primero.fecha, hasta: ultimo.fecha } : null;
}

/** Compara sin dividir: 12 de 13 contra 11 de 12. */
const llenado = (a: Indicadores, b: Indicadores) =>
  a.vendidas * b.habitaciones - b.vendidas * a.habitaciones;

/** El día pasado más lleno; null si ninguno vendió o si hay empate: no se puede nombrar uno. */
export function diaMasLleno(dias: readonly DiaDeOcupacion[]): DiaDeOcupacion | null {
  const [primero, segundo] = dias
    .filter((d) => yaPaso(d) && d.habitaciones > 0 && d.vendidas > 0)
    .sort((a, b) => llenado(b, a));
  return primero && segundo && llenado(primero, segundo) > 0 ? primero : null;
}
