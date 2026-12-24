import { Dinero, exito, fallo, leerTextoVisible, type Resultado } from '@gesthor/dominio';
import { type ErrorFolio, errorFolio } from './errores-folio';

export const MEDIOS = ['efectivo', 'tarjeta', 'nequi', 'transferencia'] as const;
export type Medio = (typeof MEDIOS)[number];

/** De una lista y no escritos a mano: van a la actividad y no pueden traer datos del huésped (ADR-0016). */
export const MOTIVOS_CONSUMO = [
  'valor-equivocado',
  'repetido',
  'otra-cuenta',
  'no-recibido',
] as const;
export const MOTIVOS_PAGO = [...MOTIVOS_CONSUMO, 'medio-equivocado'] as const;
export type MotivoAnulacion = (typeof MOTIVOS_PAGO)[number];

/** Lo que se anota en la cuenta. No se edita ni se borra: se anula con otro igual en contra (#87). */
export type MovimientoNuevo = {
  readonly id: string;
  readonly reservaId: string;
  /** Negativo solo si anula a otro. */
  readonly monto: Dinero;
  /** El renglón que deshace y por qué; null: es un original. */
  readonly anulacion: { readonly anulaId: string; readonly motivo: MotivoAnulacion } | null;
} & (
  | {
      readonly tipo: 'consumo';
      readonly concepto: string;
      readonly medio: null;
      /** Quién lo paga lo dice su reparto (ADR-0028). */
      readonly cuenta: 1;
    }
  | {
      readonly tipo: 'pago';
      readonly concepto: null;
      readonly medio: Medio;
      /** La que recibe el pago, de 1 a 5. */
      readonly cuenta: number;
    }
);

export type Movimiento = MovimientoNuevo & { readonly registradoEn: Date };

/** El tope frena un cero de más; el de un pago es lo que falta. */
const MAXIMO_CONSUMO = Dinero.dePesos(100_000_000n);

export function leerConsumo(pedido: {
  readonly concepto: string;
  readonly monto: Dinero;
}): Resultado<string, ErrorFolio> {
  const concepto = leerTextoVisible(pedido.concepto.normalize('NFC'), { minimo: 2, maximo: 80 });
  if (concepto === null) return fallo(errorFolio('folio.concepto_invalido'));
  if (pedido.monto.esMayorQue(MAXIMO_CONSUMO)) return fallo(errorFolio('folio.monto_invalido'));
  return exito(concepto);
}

/** El mismo pedido enviado otra vez, y no otro que usa su id. */
export const mismoMovimiento = (uno: MovimientoNuevo, otro: MovimientoNuevo): boolean =>
  uno.id === otro.id &&
  uno.reservaId === otro.reservaId &&
  uno.tipo === otro.tipo &&
  uno.concepto === otro.concepto &&
  uno.medio === otro.medio &&
  uno.cuenta === otro.cuenta &&
  uno.monto.esIgualA(otro.monto);
