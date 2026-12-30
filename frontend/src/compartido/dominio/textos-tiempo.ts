// Las fechas llegan ya leídas («2026-12-22»). Son un día, no un instante: se muestra siempre en UTC para que ninguna zona la corra.
const formato = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CO', { ...opciones, timeZone: 'UTC' });
const DIA = formato({ day: 'numeric', month: 'long' });
const CON_ANO = formato({ day: 'numeric', month: 'long', year: 'numeric' });
const SEMANA = formato({ weekday: 'long' });

const instante = (fecha: string) => new Date(`${fecha}T00:00:00Z`);

/** «15 de diciembre», y con el año si no es el de `hoy`. */
export const textoDia = (fecha: string, hoy: string): string =>
  (fecha.slice(0, 4) === hoy.slice(0, 4) ? DIA : CON_ANO).format(instante(fecha));

/** «martes 22 de diciembre». */
export const textoDiaSemana = (fecha: string, hoy: string = fecha): string =>
  `${SEMANA.format(instante(fecha))} ${textoDia(fecha, hoy)}`;

/** «15:00» → «3:00 p. m.». */
export function textoHora(hora: string): string {
  const numero = Number(hora.slice(0, 2));
  if (numero === 0) return '12:00 de la noche';
  if (numero === 12) return '12:00 del día';
  return numero < 12 ? `${numero}:00 a. m.` : `${numero - 12}:00 p. m.`;
}

/** «las 3:00 p. m.» o «la 1:00 p. m.», para decir hasta cuándo o desde cuándo. */
export const conArticulo = (hora: string): string =>
  `${/^(?:01|13):/.test(hora) ? 'la' : 'las'} ${textoHora(hora)}`;

const HORA_HOTEL = new Intl.DateTimeFormat('es-CO', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'America/Bogota',
});
/** «las 10:42 a. m.» de un instante. Ya termina en punto. */
export function textoALas(instante: number): string {
  const hora = HORA_HOTEL.format(instante);
  return `${/^1:/.test(hora) ? 'la' : 'las'} ${hora}`;
}

const enElHotel = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CO', { ...opciones, timeZone: 'America/Bogota' });
const HORA = { hour: 'numeric', minute: '2-digit', hour12: true } as const;
const DIA_Y_HORA = enElHotel({ day: 'numeric', month: 'short', ...HORA });
const CON_ANO_Y_HORA = enElHotel({ day: 'numeric', month: 'short', year: 'numeric', ...HORA });
const ANO = enElHotel({ year: 'numeric' });
/** «23 de dic, 11:02 a. m.»: cuándo se anotó algo en el hotel, con el año si no es el de `hoy`. */
export const textoCuando = (instante: Date, hoy: Date = new Date()): string =>
  (ANO.format(instante) === ANO.format(hoy) ? DIA_Y_HORA : CON_ANO_Y_HORA)
    .format(instante)
    // La hora no se parte al final del renglón.
    .replace(/\s([ap]\.)\s(m\.)$/, '\u00a0$1\u00a0$2');
