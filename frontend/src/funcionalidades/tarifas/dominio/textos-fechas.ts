import type { Fecha } from '@gesthor/dominio';

// Una fecha es un día, no un instante: se muestra siempre en UTC para que ninguna zona la corra.
const formato = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CO', { ...opciones, timeZone: 'UTC' });
const DIA = formato({ day: 'numeric', month: 'long' });
const CON_ANO = formato({ day: 'numeric', month: 'long', year: 'numeric' });
const SEMANA = formato({ weekday: 'long' });

const instante = (fecha: Fecha) => new Date(`${fecha}T00:00:00Z`);

/** «15 de diciembre», y con el año si no es el de `hoy`. */
export const textoDia = (fecha: Fecha, hoy: Fecha): string =>
  (fecha.slice(0, 4) === hoy.slice(0, 4) ? DIA : CON_ANO).format(instante(fecha));

/** «martes 22 de diciembre». */
export const textoDiaSemana = (fecha: Fecha, hoy: Fecha): string =>
  `${SEMANA.format(instante(fecha))} ${textoDia(fecha, hoy)}`;

export const textoNoches = (n: number): string => (n === 1 ? '1 noche' : `${n} noches`);

/** «Del 15 de diciembre al 15 de enero de 2027», o «Solo la noche del 24 de diciembre». */
export const textoRango = (desde: Fecha, hasta: Fecha, hoy: Fecha): string =>
  desde === hasta
    ? `Solo la noche del ${textoDia(desde, hoy)}`
    : `Del ${textoDia(desde, hoy)} al ${textoDia(hasta, hoy)}`;
