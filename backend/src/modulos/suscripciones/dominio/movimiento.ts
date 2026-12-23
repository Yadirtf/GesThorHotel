import type { CodigoModulo } from '@gesthor/catalogo';
import { fechaEn, sumarDias } from '@gesthor/dominio';

export const MS_DIA = 86_400_000;

/** Por qué se otorgó un derecho. Cada origen se cuenta aparte (ADR-0011). */
export type OrigenDerecho = 'suscripcion' | 'prueba' | 'regalo';

/** Un movimiento nuevo de la bitácora de una sede. El actor y la fecha de registro los pone la base. */
export interface MovimientoNuevo {
  readonly modulo: CodigoModulo;
  readonly tipo: 'otorgar' | 'revocar';
  readonly origen: OrigenDerecho;
  /** Desde cuándo vale; en `revocar`, el instante del corte. */
  readonly desde: Date;
  /** null: no vence. Solo al otorgar una suscripción; en `revocar` siempre es null. */
  readonly venceEn: Date | null;
  readonly motivo: string | null;
  /** El que otorgó la suscripción; en `revocar`, el que se devolvió y es lo único que se corta. */
  readonly pagoRef: string | null;
  /** La que generó la consola al dar una prueba o un regalo: repetirla no lo da dos veces (#74). */
  readonly solicitudId: string | null;
}

/** Lo que hace falta de la bitácora para calcular el estado, en orden de registro. */
export type Movimiento = Omit<MovimientoNuevo, 'motivo'>;

/** La bitácora de una sede y el instante en que se decide un cambio. */
export interface Situacion {
  readonly movimientos: readonly Movimiento[];
  readonly ahora: Date;
}

/** Fecha de Colombia, `AAAA-MM-DD`. */
export const fechaEnColombia = (instante: Date) => fechaEn(instante, 'America/Bogota');

/** Medianoche de Colombia al terminar `dias` días, contando el de hoy: nada se corta a mitad de turno. */
export const finDeCortesia = (desde: Date, dias: number): Date =>
  new Date(`${sumarDias(fechaEnColombia(desde), dias)}T00:00:00-05:00`);

/** Lo que PostgreSQL no guarda en un text: NUL y sustitutos sueltos. */
const NO_SE_GUARDA = /[\0\p{Cs}]/u;

export const motivoValido = (motivo: string | null): boolean =>
  motivo !== null && motivo.length >= 1 && motivo.length <= 500 && !NO_SE_GUARDA.test(motivo);
