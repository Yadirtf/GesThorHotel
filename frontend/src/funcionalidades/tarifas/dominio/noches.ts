import { diasEntre, type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

import type { Temporada } from './tarifas';

export const MAXIMO_NOCHES = 366;

export const contarNoches = (desde: Fecha, hasta: Fecha): number => diasEntre(desde, hasta) + 1;

export const cruzan = (
  una: Pick<Temporada, 'desde' | 'hasta'>,
  otra: Pick<Temporada, 'desde' | 'hasta'>,
): boolean => una.desde <= otra.hasta && otra.desde <= una.hasta;

/** El mismo día un año después; el 29 de febrero pasa al 28 si ese año no lo tiene. */
export function unAnoDespues(fecha: Fecha): Fecha {
  const ano = String(Number(fecha.slice(0, 4)) + 1).padStart(4, '0');
  return leerFecha(`${ano}${fecha.slice(4)}`) ?? sumarDias(leerFecha(`${ano}-03-01`) ?? fecha, -1);
}

/** Las mismas noches, el próximo año en que todavía no hayan pasado. */
export function proximasNoches(
  { desde, hasta }: Pick<Temporada, 'desde' | 'hasta'>,
  hoy: Fecha,
): { readonly desde: Fecha; readonly hasta: Fecha } {
  const siguientes = { desde: unAnoDespues(desde), hasta: unAnoDespues(hasta) };
  return siguientes.hasta < hoy ? proximasNoches(siguientes, hoy) : siguientes;
}
