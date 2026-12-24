import { diasEntre, type Fecha, fechaEn, leerFecha, sumarDias } from '@gesthor/dominio';

import type { Estadia } from './reserva';

/** Los mismos límites que aplica la API. */
export const MAXIMO_NOCHES = 366;
export const MAXIMO_DIAS_DE_ANTICIPACION = 730;
export const MAXIMO_PERSONAS = 20;

/** La noche en curso: hasta las 5 a. m. todavía es la de ayer. La API usa la misma hora. */
export const nocheEnElHotel = (ahora: Date = new Date()): Fecha =>
  hoyEnElHotel(new Date(ahora.getTime() - 5 * 60 * 60_000));

export const hoyEnElHotel = (ahora: Date = new Date()): Fecha => fechaEn(ahora, 'America/Bogota');

/** Lo que hay en los dos campos de fecha: puede estar vacío o a medio escribir. */
export interface FechasEscritas {
  readonly entrada: string;
  readonly salida: string;
}

export const primeraEntrada = (hoy: Fecha): Fecha => sumarDias(hoy, -1);

export type ErroresFechas = Partial<Readonly<Record<'entrada' | 'salida', string>>>;

export const nochesDe = ({ entrada, salida }: Estadia): number => diasEntre(entrada, salida);

export function validarFechas({ entrada, salida }: FechasEscritas, hoy: Fecha): ErroresFechas {
  const desde = leerFecha(entrada);
  const hasta = leerFecha(salida);
  if (!desde) return { entrada: 'Elige la fecha de entrada.' };
  // Pasada la medianoche todavía llega gente a dormir la noche de ayer.
  if (desde < primeraEntrada(hoy)) return { entrada: 'Esa entrada ya pasó. Elige otra fecha.' };
  if (diasEntre(hoy, desde) > MAXIMO_DIAS_DE_ANTICIPACION) {
    return { entrada: 'Puedes reservar hasta con dos años de anticipación.' };
  }
  if (!hasta || hasta <= desde) return { salida: 'La salida va después de la entrada.' };
  if (diasEntre(desde, hasta) > MAXIMO_NOCHES) {
    return { salida: `Una reserva puede tener hasta ${MAXIMO_NOCHES} noches.` };
  }
  return {};
}

/** Las fechas escritas, si ya se puede preguntar por ellas. */
export function leerEstadia(escritas: FechasEscritas, hoy: Fecha): Estadia | null {
  const entrada = leerFecha(escritas.entrada);
  const salida = leerFecha(escritas.salida);
  return entrada && salida && Object.keys(validarFechas(escritas, hoy)).length === 0
    ? { entrada, salida }
    : null;
}

const nochesEscritas = ({ entrada, salida }: FechasEscritas): number | null => {
  const [desde, hasta] = [leerFecha(entrada), leerFecha(salida)];
  return desde && hasta && hasta > desde ? diasEntre(desde, hasta) : null;
};

/**
 * Al mover la entrada se conservan las noches: quien llama cambia de día, no de plan. Al teclear, la fecha queda vacía
 * o en otro mes por un momento: por eso se recuerdan las `noches` de la última vez que las dos se entendían.
 */
export function moverEntrada(
  previas: FechasEscritas,
  nueva: string,
  recordadas: number | null,
): FechasEscritas & { readonly noches: number | null } {
  const noches = nochesEscritas(previas) ?? recordadas;
  const ahora = leerFecha(nueva);
  const salida = ahora && noches !== null ? sumarDias(ahora, noches) : previas.salida;
  return { entrada: nueva, salida, noches };
}
