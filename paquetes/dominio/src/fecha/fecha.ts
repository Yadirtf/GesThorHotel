declare const marca: unique symbol;

/**
 * Un día del calendario, `AAAA-MM-DD`, sin hora ni zona. Como texto se compara y se ordena bien (`<`, `>`), viaja
 * igual en JSON y en una columna `date`, y nunca se corre un día por la zona horaria.
 */
export type Fecha = string & { readonly [marca]: 'Fecha' };

const FORMATO = /^\d{4}-\d{2}-\d{2}$/;
const MS_POR_DIA = 86_400_000;

/** Fuera de los años 0000 a 9999 el texto ya no se ordenaría bien: es un error de quien llama. */
function aFecha(ms: number): Fecha {
  const texto = new Date(ms).toISOString().slice(0, 10);
  if (!FORMATO.test(texto)) throw new RangeError('La fecha se sale del calendario');
  return texto as Fecha;
}
const aMs = (fecha: Fecha): number => Date.parse(`${fecha}T00:00:00Z`);

/** Estricta: el 30 de febrero o una hora de más dan null. */
export function leerFecha(texto: string): Fecha | null {
  if (!FORMATO.test(texto)) return null;
  const ms = Date.parse(`${texto}T00:00:00Z`);
  return !Number.isNaN(ms) && aFecha(ms) === texto ? (texto as Fecha) : null;
}

export const sumarDias = (fecha: Fecha, dias: number): Fecha =>
  aFecha(aMs(fecha) + dias * MS_POR_DIA);

/** Días de `desde` a `hasta`; negativo si van al revés. */
export const diasEntre = (desde: Fecha, hasta: Fecha): number =>
  Math.round((aMs(hasta) - aMs(desde)) / MS_POR_DIA);

/** Qué hora es en una zona horaria en ese instante, «HH:MM» de 00:00 a 23:59: como texto se ordena bien. */
export const horaEn = (instante: Date, zona: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: zona,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instante);

/** Qué día es en una zona horaria (`America/Bogota`) en ese instante. */
export function fechaEn(instante: Date, zona: string): Fecha {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instante);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  const fecha = leerFecha(`${parte('year')}-${parte('month')}-${parte('day')}`);
  if (!fecha) throw new RangeError('El instante no cae en un día del calendario');
  return fecha;
}
