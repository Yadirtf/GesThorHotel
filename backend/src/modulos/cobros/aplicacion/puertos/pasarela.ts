import type { Dinero } from '@gesthor/dominio';
import type { ModoPago, Transaccion } from '../../dominio/pago';

export interface PorCobrar {
  readonly referencia: string;
  readonly total: Dinero;
  readonly venceEn: Date;
}

/** Con lo que se paga en la página de la pasarela. Nada de esto es secreto. */
export interface EnlaceDePago {
  readonly enlace: string;
  readonly venceEn: Date;
}

export interface Pasarela {
  /** Con las llaves de prueba no se mueve dinero: lo que se pague así no activa nada (#82). */
  readonly modo: ModoPago;
  /**
   * Lo que la pasarela sabe de una transacción; null si no existe. Falla si no responde. Es la única fuente de un
   * pago: ni el navegador ni un evento lo dan por aprobado.
   */
  consultar(transaccionId: string): Promise<Transaccion | null>;
  /** Firma lo que se va a cobrar: quien cambie el monto en el navegador no puede pagar. */
  enlazar(cobro: PorCobrar): EnlaceDePago;
}
/** null cuando faltan las llaves: el pago queda cerrado y lo demás sigue igual. */
export const PASARELA = Symbol('Pasarela');
