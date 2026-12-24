import type { Dinero, Fecha, Resultado } from '@gesthor/dominio';

import type { ErrorVer } from './folio';

/** Una reserva por llegar que nadie ha asegurado con un pago (#94). Cuáles son lo decide la API. */
export interface SinAnticipo {
  readonly reservaId: string;
  readonly numero: number;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly huesped: string | null;
  readonly grupo: {
    readonly grupoId: string;
    readonly numero: number;
    /** null: no autorizó sus datos. */
    readonly responsable: string | null;
  } | null;
  readonly total: Dinero;
}
export interface ListaDeSinAnticipo {
  /** Primero la que llega antes. */
  readonly reservas: readonly SinAnticipo[];
  readonly hayMas: boolean;
}
export type RespuestaSinAnticipo = Promise<Resultado<ListaDeSinAnticipo, ErrorVer>>;

/** A quién pedírselo: el grupo entero es uno solo, porque un pago lo cubre. */
export interface PorPedir {
  readonly primera: SinAnticipo;
  readonly cuantas: number;
  /** Lo que valen las que faltan por llegar. */
  readonly total: Dinero;
}
export function porPedir(reservas: readonly SinAnticipo[]): readonly PorPedir[] {
  const filas = new Map<string, PorPedir>();
  for (const reserva of reservas) {
    const llave = reserva.grupo?.grupoId ?? reserva.reservaId;
    const previa = filas.get(llave);
    filas.set(llave, {
      primera: previa?.primera ?? reserva,
      cuantas: (previa?.cuantas ?? 0) + 1,
      total: previa ? previa.total.sumar(reserva.total) : reserva.total,
    });
  }
  return [...filas.values()];
}
