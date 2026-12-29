import { Dinero, type Fecha, sumarDias } from '@gesthor/dominio';
import { type Clase, claseDe, type Movimiento, type MovimientoNuevo } from './movimiento';

/** El check-out. */
export interface Cierre {
  readonly salidaId: string;
  readonly registradaEn: Date;
}

/** Lo vendido: lo pone el módulo de reservas y aquí no se copia (ADR-0024). */
export interface Cuenta {
  readonly reservaId: string;
  readonly numero: number;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly huespedId: string | null;
  /** La que se le factura: la suya o la de su grupo. */
  readonly companiaId: string | null;
  /** Desde qué día lo que debe ya no puede bajar; null: ya no puede. */
  readonly firmeDesde: Fecha | null;
  readonly noches: readonly { readonly fecha: Fecha; readonly precio: Dinero }[];
  readonly cancelacion: { readonly penalidad: Dinero } | null;
  /** La que empezó a usar al llegar; null: no se ha hecho el check-in. */
  readonly primeraNoche: Fecha | null;
  /** Cambia con cada cambio de fechas, habitación o llegada. */
  readonly version: number;
  /** El check-out (#102): desde ahí los cargos no cambian. */
  readonly cierre: Cierre | null;
}

export interface Totales {
  /** Cero si se canceló: lo que se cobra es la penalidad. */
  readonly alojamiento: Dinero;
  readonly penalidad: Dinero;
  readonly consumos: Dinero;
  /** Menos lo devuelto. */
  readonly pagos: Dinero;
  /** Lo que quedó debiendo una empresa (#101). No es dinero recibido. */
  readonly trasladado: Dinero;
  /** Lo que falta por pagar. Negativo: saldo a favor del huésped. Se calcula siempre, nunca se guarda. */
  readonly saldo: Dinero;
}

const MAXIMOS = { consumo: 400, pago: 100, devolucion: 100 } as const;

export const sumar = (montos: readonly Dinero[]): Dinero =>
  montos.reduce((suma, monto) => suma.sumar(monto), Dinero.cero());

export function totalesDe(
  { noches, cancelacion }: Cuenta,
  movimientos: readonly MovimientoNuevo[],
  traslados: readonly { readonly monto: Dinero }[],
): Totales {
  const de = (tipo: Movimiento['tipo']) =>
    sumar(movimientos.filter((m) => m.tipo === tipo).map((m) => m.monto));
  const alojamiento = cancelacion ? Dinero.cero() : sumar(noches.map((n) => n.precio));
  const penalidad = cancelacion?.penalidad ?? Dinero.cero();
  const [consumos, pagos] = [de('consumo'), de('pago')];
  const trasladado = sumar(traslados.map((t) => t.monto));
  return {
    ...{ alojamiento, penalidad, consumos, pagos, trasladado },
    saldo: alojamiento.sumar(penalidad).sumar(consumos).restar(pagos).restar(trasladado),
  };
}

/** Desde el día de entrada hasta el siguiente a la salida: lo del minibar se ve al revisar la habitación. */
export const admiteConsumos = (
  { entrada, salida, cancelacion, cierre }: Cuenta,
  hoy: Fecha,
): boolean =>
  cancelacion === null && cierre === null && hoy >= entrada && hoy <= sumarDias(salida, 1);

/** Sigue en pie y no ha terminado: lo único que se ve con PIN. */
export const estaVigente = ({ salida, cancelacion }: Cuenta, hoy: Fecha): boolean =>
  cancelacion === null && salida >= hoy;

/** Sin contar las anulaciones: en una cuenta llena también se corrige. */
export const estaLlena = (movimientos: readonly Movimiento[], clase: Clase): boolean =>
  movimientos.filter((m) => claseDe(m) === clase && !m.anulacion).length >= MAXIMOS[clase];
