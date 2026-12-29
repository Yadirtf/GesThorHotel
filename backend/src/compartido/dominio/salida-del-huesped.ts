import { type Fecha, sumarDias } from '@gesthor/dominio';

/**
 * Si el huésped se va hoy, hasta cuándo se le cobra (#102, ADR-0036): paga las noches que ya pasaron desde su entrada y,
 * como mínimo, la primera que usó. La que empieza hoy ya no.
 */
export function salidaSiSeVa(primeraNoche: Fecha, hoy: Fecha): Fecha {
  const siguiente = sumarDias(primeraNoche, 1);
  return siguiente > hoy ? siguiente : hoy;
}

/** Desde qué día puede hacer el check-out: el de su salida o, si solo queda la noche en que llegó, ese mismo día. */
export const saleDesde = (salida: Fecha, primeraNoche: Fecha | null): Fecha =>
  primeraNoche !== null && salida === sumarDias(primeraNoche, 1) ? primeraNoche : salida;
