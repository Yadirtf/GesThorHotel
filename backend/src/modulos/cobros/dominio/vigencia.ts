import { type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

/** Los días que cubre un pago, en fecha de Colombia. */
export interface Vigencia {
  readonly desde: Fecha;
  /** El primer día que ya no cubre. */
  readonly hasta: Fecha;
}

/** Un mes desde ese día: del 23 al 22 del siguiente. Si el siguiente no tiene ese día, se recorta a su
 * último: pagado el 31 de enero, cubre hasta el 27 de febrero. */
export function vigenciaDesde(desde: Fecha): Vigencia {
  const [anio = 0, mes = 0, dia = 0] = desde.split('-').map(Number);
  const [enAnio, enMes] = mes === 12 ? [anio + 1, 1] : [anio, mes + 1];
  const dos = (n: number) => String(n).padStart(2, '0');
  for (let d = dia; d > 0; d -= 1) {
    const hasta = leerFecha(`${String(enAnio).padStart(4, '0')}-${dos(enMes)}-${dos(d)}`);
    if (hasta) return { desde, hasta };
  }
  throw new RangeError('Ese día no tiene un mes siguiente');
}

/** Si ese día el pago todavía cubre. */
export const estadoDelPlan = ({ hasta }: Pick<Vigencia, 'hasta'>, hoy: Fecha) =>
  hasta > hoy ? 'vigente' : 'vencido';

export const ultimoDia = ({ hasta }: Pick<Vigencia, 'hasta'>): Fecha => sumarDias(hasta, -1);

/** Medianoche de Colombia, que no cambia de hora en el año. */
export const inicioDelDia = (fecha: Fecha): Date => new Date(`${fecha}T00:00:00-05:00`);
