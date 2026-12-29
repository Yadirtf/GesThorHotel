import { Dinero, type Fecha, finDeRetracto, porcentajeDePuntos, sumarDias } from '@gesthor/dominio';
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

/** Las condiciones con que se vendió: las de su política y su plan, no las de hoy. */
export interface Condiciones extends Pick<PoliticaSede, 'horaEntrada' | 'diasCancelacionGratis'> {
  /** El día en que se vendió con un plan no reembolsable (#79); null si no lo era. */
  readonly noReembolsableDesde: Fecha | null;
}

/** El día y la hora («HH:MM») en el hotel. */
export interface Momento {
  readonly fecha: Fecha;
  readonly hora: string;
}

/** Hasta cuándo se puede marcar que no llegó. Corto: el check-in pudo no anotarse. */
export const DIAS_PARA_NO_SHOW = 7;
/** Lo máximo que permite la Ley 300 de 1996, art. 65, sobre el total. */
const PENALIDAD = porcentajeDePuntos(20n);

/**
 * Qué se puede hacer hoy con una reserva vigente. Desde el día siguiente a la entrada ya no se cancela por el huésped:
 * o no llegó, o es una salida anticipada (#102). Con check-in, primero se deshace.
 */
export function motivosPosibles(
  { entrada, llegada }: Pick<Noches, 'entrada'> & { readonly llegada: object | null },
  hoy: Fecha,
): readonly Motivo[] {
  if (llegada) return [];
  if (hoy <= entrada) return ['huesped', 'hotel'];
  // El hotel, un día más: se puede vender con entrada de ayer y equivocarse.
  if (hoy === sumarDias(entrada, 1)) return ['hotel', 'no-show'];
  return hoy <= sumarDias(entrada, DIAS_PARA_NO_SHOW) ? ['no-show'] : [];
}

/**
 * El primer día en que lo que debe ya no baja al cancelarla, marcar que no llegó ni cambiarle las fechas. null: ya es así,
 * porque llegó o se canceló (#101). Irse antes sí la baja, pero no mientras la deba una empresa (ADR-0036).
 */
export function firmeDesde({
  entrada,
  salida,
  llegada,
  cancelacion,
}: Noches & {
  readonly llegada: object | null;
  readonly cancelacion: object | null;
}): Fecha | null {
  if (llegada || cancelacion) return null;
  const [terminada, sinNoShow] = [sumarDias(salida, 1), sumarDias(entrada, DIAS_PARA_NO_SHOW + 1)];
  return terminada > sinNoShow ? terminada : sinNoShow;
}

/** Hasta cuándo cancelar es gratis: ese minuto incluido, siempre, o nunca lo fue. */
export type PlazoGratis = Momento | 'siempre' | 'nunca';

export function plazoGratis(
  { entrada }: Noches,
  { diasCancelacionGratis, horaEntrada, noReembolsableDesde }: Condiciones,
): PlazoGratis {
  if (noReembolsableDesde !== null) {
    const retracto = finDeRetracto(noReembolsableDesde, entrada);
    if (retracto === null) return 'nunca';
    return { fecha: retracto, hora: retracto === entrada ? horaEntrada : '23:59' };
  }
  return diasCancelacionGratis === null
    ? 'siempre'
    : { fecha: sumarDias(entrada, -diasCancelacionGratis), hora: horaEntrada };
}

const yaPaso = (limite: Momento, ahora: Momento): boolean =>
  ahora.fecha > limite.fecha || (ahora.fecha === limite.fecha && ahora.hora > limite.hora);

/** Lo que corresponde cobrar si se hace ahora, en pesos enteros y hacia abajo: nunca más del 20 %. */
export function penalidadDe(
  motivo: Motivo,
  reserva: Noches & { readonly total: Dinero },
  condiciones: Condiciones,
  ahora: Momento,
): Dinero {
  const plazo = plazoGratis(reserva, condiciones);
  const aTiempo = plazo === 'siempre' || (plazo !== 'nunca' && !yaPaso(plazo, ahora));
  if (motivo === 'hotel' || aTiempo) return Dinero.cero();
  return penalidadMaxima(reserva.total);
}

export const penalidadMaxima = (total: Dinero): Dinero =>
  total.porcentaje(PENALIDAD, 'truncar').redondearAPesos('truncar');
