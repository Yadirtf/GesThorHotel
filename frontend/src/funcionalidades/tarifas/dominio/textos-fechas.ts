import type { Fecha } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';

export const textoNoches = (n: number): string => (n === 1 ? '1 noche' : `${n} noches`);

const mismoAno = (una: Fecha, otra: Fecha) => una.slice(0, 4) === otra.slice(0, 4);

/** «Del 15 de diciembre al 15 de enero de 2027»: el año se dice una vez si es el mismo en las dos. */
export function textoRango(desde: Fecha, hasta: Fecha, hoy: Fecha): string {
  if (desde === hasta) return `Solo la noche del ${textoDia(desde, hoy)}`;
  return `Del ${textoDia(desde, mismoAno(desde, hasta) ? desde : hoy)} al ${textoDia(hasta, hoy)}`;
}
