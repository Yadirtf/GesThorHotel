import { Dinero, type Fecha, porcentajeDePuntos, sumarDias } from '@gesthor/dominio';
import type { Noches } from './noches';
import type { PoliticaSede } from './politica-sede';

/**
 * Por qué se liberan las noches (#95). `hotel`: fue un error al reservar o el hotel no puede recibirlo, y nunca
 * cuesta. `no-show`: no llegó y no avisó.
 */
export const MOTIVOS = ['huesped', 'hotel', 'no-show'] as const;
export type Motivo = (typeof MOTIVOS)[number];

export interface Cancelacion {
  readonly motivo: Motivo;
  readonly penalidad: Dinero;
}

/** Las condiciones con que se vendió: las de su política, no las de hoy. */
export type Condiciones = Pick<PoliticaSede, 'horaEntrada' | 'diasCancelacionGratis'>;

/** El día y la hora («HH:MM») en el hotel. */
export interface Momento {
  readonly fecha: Fecha;
  readonly hora: string;
}

/** Hasta cuándo se puede marcar que no llegó. Corto: la app aún no sabe si el huésped está alojado (#98). */
export const DIAS_PARA_NO_SHOW = 7;
/** Lo máximo que permite la Ley 300 de 1996, art. 65, sobre el total. */
const PENALIDAD = porcentajeDePuntos(20n);

/**
 * Qué se puede hacer hoy con una reserva vigente. Desde el día siguiente a la entrada ya no se cancela por el huésped:
 * o no llegó, o es una salida anticipada (#102).
 */
export function motivosPosibles({ entrada }: Noches, hoy: Fecha): readonly Motivo[] {
  if (hoy <= entrada) return ['huesped', 'hotel'];
  // El hotel, un día más: se puede vender con entrada de ayer y equivocarse.
  if (hoy === sumarDias(entrada, 1)) return ['hotel', 'no-show'];
  return hoy <= sumarDias(entrada, DIAS_PARA_NO_SHOW) ? ['no-show'] : [];
}

/** El último minuto en que cancelar es gratis; null: nunca cuesta. */
export const gratisHasta = (
  { entrada }: Noches,
  { diasCancelacionGratis, horaEntrada }: Condiciones,
): Momento | null =>
  diasCancelacionGratis === null
    ? null
    : { fecha: sumarDias(entrada, -diasCancelacionGratis), hora: horaEntrada };

const yaPaso = (limite: Momento, ahora: Momento): boolean =>
  ahora.fecha > limite.fecha || (ahora.fecha === limite.fecha && ahora.hora > limite.hora);

/** Lo que corresponde cobrar si se hace ahora, en pesos enteros y hacia abajo: nunca más del 20 %. */
export function penalidadDe(
  motivo: Motivo,
  reserva: Noches & { readonly total: Dinero },
  condiciones: Condiciones,
  ahora: Momento,
): Dinero {
  const limite = gratisHasta(reserva, condiciones);
  if (motivo === 'hotel' || limite === null || !yaPaso(limite, ahora)) return Dinero.cero();
  return reserva.total.porcentaje(PENALIDAD, 'truncar').redondearAPesos('truncar');
}
