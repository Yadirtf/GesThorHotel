import type { Fecha } from '@gesthor/dominio';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';

import { nochesDe } from './estadia';
import type { Estadia } from './reserva';

/** «del viernes 26 al domingo 28 de diciembre»: lo que se repite se dice una vez. */
export function textoFechas({ entrada, salida }: Estadia, hoy: Fecha): string {
  const hasta = textoDiaSemana(salida, hoy);
  const mismoMes = entrada.slice(0, 7) === salida.slice(0, 7);
  const mismoAno = entrada.slice(0, 4) === salida.slice(0, 4);
  const desde = textoDiaSemana(entrada, mismoAno ? entrada : hoy);
  return `del ${mismoMes ? desde.replace(/ de .*$/, '') : desde} al ${hasta}`;
}

export const textoEstadia = (estadia: Estadia, hoy: Fecha): string =>
  `${textoNoches(nochesDe(estadia))}: ${textoFechas(estadia, hoy)}`;
