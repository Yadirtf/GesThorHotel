import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorFolio, errorFolio } from './errores-folio';
import type { Medio } from './movimiento';
import {
  MOTIVOS_PAGO_COMPANIA,
  MOTIVOS_RETENCION,
  type MotivoPagoCompania,
  type MotivoRetencion,
  type Retencion,
} from './pago-compania';

export type MotivoDeAnular = MotivoPagoCompania | MotivoRetencion;

/** Por dónde entró el dinero o, si no entró, qué impuesto retuvo la empresa. */
export type ComoPago =
  | { readonly medio: Medio; readonly retencion: null }
  | { readonly medio: null; readonly retencion: Retencion };

export type PagoNuevo = ComoPago & {
  readonly id: string;
  readonly companiaId: string;
  /** Negativo si anula a otro. */
  readonly monto: Dinero;
  readonly anulacion: { readonly anulaId: string; readonly motivo: MotivoDeAnular } | null;
};

/** Uno que ya está guardado, y por qué se anuló si se anuló. */
export type PagoGuardado = PagoNuevo & { readonly anuladoPor: MotivoDeAnular | null };

/** Lo de una empresa en la sede activa. */
export interface PosicionEnSede {
  readonly debe: Dinero;
  /** Las cuentas que se le han pasado, sin las deshechas. */
  readonly pasado: Dinero;
  /** Lo que ha retenido, sin lo anulado. */
  readonly retenido: Dinero;
}

/** Entre las tres retenciones no llegan a tanto; más que eso es un error al escribir. */
const MAXIMO_RETENIDO = 15n;

export const retieneDeMas = ({ pasado, retenido }: Omit<PosicionEnSede, 'debe'>): boolean =>
  retenido.multiplicar(100n).esMayorQue(pasado.multiplicar(MAXIMO_RETENIDO));

/** Lo que impide anotarlo con lo que la empresa debe ahora; null si se puede. */
export function impedimentoDePago(
  { monto, retencion }: Pick<PagoNuevo, 'monto' | 'retencion'>,
  saldoVisto: Dinero,
  { debe, pasado, retenido }: PosicionEnSede,
): ErrorFolio | null {
  if (!debe.esIgualA(saldoVisto)) return errorFolio('folio.deuda_cambio');
  if (monto.esMayorQue(debe)) return errorFolio('folio.pago_mayor_a_la_deuda');
  return retencion !== null && retieneDeMas({ pasado, retenido: retenido.sumar(monto) })
    ? errorFolio('folio.retencion_excesiva')
    : null;
}

/** Si lo que ya pagó o retuvo impide quitarle una cuenta de ese valor (#101). */
export const cubreEsaCuenta = (valor: Dinero, { debe, pasado, retenido }: PosicionEnSede) =>
  valor.esMayorQue(debe) || retieneDeMas({ pasado: pasado.restar(valor), retenido });

/** El mismo envío otra vez. */
export const mismoPago = (a: PagoNuevo, b: PagoNuevo): boolean =>
  a.anulacion === null &&
  a.companiaId === b.companiaId &&
  a.medio === b.medio &&
  a.retencion === b.retencion &&
  a.monto.esIgualA(b.monto);

/** El inverso completo; null si ya estaba anulado por lo mismo, que es el mismo pedido repetido. */
export function anularPagoDe(
  original: PagoGuardado | null,
  companiaId: string,
  motivo: MotivoDeAnular,
  id: string,
): Resultado<PagoNuevo | null, ErrorFolio> {
  if (original?.companiaId !== companiaId) return fallo(errorFolio('folio.pago_no_encontrado'));
  if (original.anulacion) return fallo(errorFolio('folio.es_anulacion'));
  const { anuladoPor, ...pago } = original;
  if (anuladoPor)
    return anuladoPor === motivo ? exito(null) : fallo(errorFolio('folio.ya_anulado'));
  const posibles: readonly string[] =
    original.retencion === null ? MOTIVOS_PAGO_COMPANIA : MOTIVOS_RETENCION;
  if (!posibles.includes(motivo)) return fallo(errorFolio('folio.motivo_invalido'));
  return exito({ ...pago, id, monto: pago.monto.negar(), anulacion: { anulaId: pago.id, motivo } });
}
