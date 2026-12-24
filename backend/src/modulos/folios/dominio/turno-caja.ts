import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { esEnPesos, type PorMedio, type RenglonArqueo } from './arqueo';
import { type ErrorCaja, errorCaja } from './errores-caja';

/** La caja de una persona en una sede, desde que la abre con su base hasta que la cuenta y la cierra (ADR-0030). */
export interface TurnoCaja {
  readonly id: string;
  /** La cuenta de quien responde por el dinero. */
  readonly abiertoPor: string;
  readonly abiertoEn: Date;
  readonly base: Dinero;
  readonly cierre: Cierre | null;
}

export interface Cierre {
  readonly cerradoPor: string;
  readonly cerradoEn: Date;
  readonly renglones: readonly RenglonArqueo[];
}

/** Con lo que hoy suma cada medio: después de cerrar solo lo mueve una anulación. */
export interface TurnoConRecibido {
  readonly turno: TurnoCaja;
  readonly recibido: PorMedio;
}

const MAXIMO_BASE = Dinero.dePesos(100_000_000n);

export const leerBase = (base: Dinero): Resultado<Dinero, ErrorCaja> =>
  !esEnPesos(base) || base.esNegativo() || base.esMayorQue(MAXIMO_BASE)
    ? fallo(errorCaja('caja.base_invalida'))
    : exito(base);
