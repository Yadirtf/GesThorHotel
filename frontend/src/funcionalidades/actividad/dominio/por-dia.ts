import { type Fecha, fechaEn, sumarDias } from '@gesthor/dominio';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';

import type { Movimiento } from './actividad';

const ZONA = 'America/Bogota';
const HORA = new Intl.DateTimeFormat('es-CO', {
  timeZone: ZONA,
  hour: 'numeric',
  minute: '2-digit',
});

/** Hoy en Colombia, aunque el equipo esté en otra zona. */
export const hoyEnColombia = (ahora: Date = new Date()): Fecha => fechaEn(ahora, ZONA);
/** «3:05 p. m.», la hora del hotel. */
export const horaDe = (instante: string): string => HORA.format(new Date(instante));

export interface Dia {
  readonly fecha: Fecha;
  readonly titulo: string;
  /** Casi siempre de a uno; las entradas y salidas seguidas van juntas para no tapar los cambios. */
  readonly filas: readonly (readonly Movimiento[])[];
}

const MINIMO_JUNTAS = 3;
const esDeRutina = ({ tipo }: Movimiento): boolean =>
  tipo === 'identidad.sesion-abierta' || tipo === 'identidad.sesion-cerrada';

function juntarRutina(movimientos: readonly Movimiento[]): Dia['filas'] {
  const tandas: Movimiento[][] = [];
  for (const movimiento of movimientos) {
    const ultima = tandas.at(-1);
    if (ultima?.[0] && esDeRutina(ultima[0]) && esDeRutina(movimiento)) ultima.push(movimiento);
    else tandas.push([movimiento]);
  }
  return tandas.flatMap((tanda) =>
    tanda.length >= MINIMO_JUNTAS ? [tanda] : tanda.map((movimiento) => [movimiento]),
  );
}

function tituloDe(fecha: Fecha, hoy: Fecha): string {
  if (fecha === hoy) return `Hoy, ${textoDiaSemana(fecha, hoy)}`;
  if (fecha === sumarDias(hoy, -1)) return `Ayer, ${textoDiaSemana(fecha, hoy)}`;
  const texto = textoDiaSemana(fecha, hoy);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Los movimientos ya vienen del más reciente al más antiguo: los días salen en ese orden. */
export function porDia(movimientos: readonly Movimiento[], hoy: Fecha): readonly Dia[] {
  const dias = new Map<Fecha, Movimiento[]>();
  for (const movimiento of movimientos) {
    const fecha = fechaEn(new Date(movimiento.ocurridoEn), ZONA);
    dias.set(fecha, [...(dias.get(fecha) ?? []), movimiento]);
  }
  return [...dias].map(([fecha, propios]) => ({
    fecha,
    titulo: tituloDe(fecha, hoy),
    filas: juntarRutina(propios),
  }));
}
