import { Dinero } from '@gesthor/dominio';
import { type Medio, MEDIOS } from './movimiento';

/** Lo que pasó por un medio de pago. Los medios nunca se suman entre sí (ADR-0030). */
export interface Recaudo {
  readonly cobradoHuespedes: Dinero;
  readonly cobradoEmpresas: Dinero;
  /** Lo que se le regresó a un huésped, en positivo. */
  readonly devuelto: Dinero;
  /** Lo que movieron las anulaciones: negativo si se anuló un pago, positivo si se anuló una devolución. */
  readonly anulado: Dinero;
  /** Lo que faltó en unas cajas no se compensa con lo que sobró en otras. */
  readonly faltante: Dinero;
  readonly sobrante: Dinero;
}
export interface RecaudoPorMedio extends Recaudo {
  readonly medio: Medio;
  /** Lo que quedó: cobrado, menos devuelto y con lo anulado. No incluye la base. */
  readonly neto: Dinero;
}
export type Anotado = Partial<Recaudo> & { readonly medio: Medio };

const CERO = Dinero.cero();
const NADA: Recaudo = {
  ...{ cobradoHuespedes: CERO, cobradoEmpresas: CERO, devuelto: CERO },
  ...{ anulado: CERO, faltante: CERO, sobrante: CERO },
};

const juntar = (a: Recaudo, b: Partial<Recaudo>): Recaudo => ({
  cobradoHuespedes: a.cobradoHuespedes.sumar(b.cobradoHuespedes ?? CERO),
  cobradoEmpresas: a.cobradoEmpresas.sumar(b.cobradoEmpresas ?? CERO),
  devuelto: a.devuelto.sumar(b.devuelto ?? CERO),
  anulado: a.anulado.sumar(b.anulado ?? CERO),
  faltante: a.faltante.sumar(b.faltante ?? CERO),
  sobrante: a.sobrante.sumar(b.sobrante ?? CERO),
});

/** Siempre los cuatro medios, también los que no se usaron. */
export const recaudoPorMedio = (anotado: readonly Anotado[]): readonly RecaudoPorMedio[] =>
  MEDIOS.map((medio) => {
    const suma = anotado.filter((a) => a.medio === medio).reduce(juntar, NADA);
    const cobrado = suma.cobradoHuespedes.sumar(suma.cobradoEmpresas);
    return { medio, ...suma, neto: cobrado.restar(suma.devuelto).sumar(suma.anulado) };
  });
