import type { Dinero, Fecha } from '@gesthor/dominio';
import type { NocheVendida } from './reserva';

/** Noches seguidas que valen lo mismo: «2 noches de $ 180.000 y 1 de $ 220.000». */
export interface Tramo {
  readonly desde: Fecha;
  readonly noches: number;
  readonly precio: Dinero;
}

/** Por qué un tipo no se le puede ofrecer a esas personas, aunque esté libre. */
export type ProblemaTipo = 'no-caben' | 'sin-precio';

/** Un tipo como se le ofrece a quien llama. Uno lleno conserva su precio, con `libres` en 0. */
export interface TipoCotizado {
  readonly tipoId: string;
  readonly nombre: string;
  readonly capacidad: number;
  readonly libres: number;
  readonly problema: ProblemaTipo | null;
  /** null si hay un problema. */
  readonly total: Dinero | null;
  readonly tramos: readonly Tramo[];
}

export const sePuedeVender = ({ libres, problema }: TipoCotizado): boolean =>
  libres > 0 && problema === null;

export function tramosDe(noches: readonly NocheVendida[]): readonly Tramo[] {
  const tramos: Tramo[] = [];
  for (const { fecha, precio } of noches) {
    const ultimo = tramos.at(-1);
    if (ultimo?.precio.esIgualA(precio)) {
      tramos[tramos.length - 1] = { ...ultimo, noches: ultimo.noches + 1 };
    } else tramos.push({ desde: fecha, noches: 1, precio });
  }
  return tramos;
}
