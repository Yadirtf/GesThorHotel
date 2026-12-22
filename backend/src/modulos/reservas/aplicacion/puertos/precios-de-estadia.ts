import type { Dinero, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { ErrorPrecio } from '../../dominio/errores-reserva';
import type { Noches } from '../../dominio/noches';
import type { NocheVendida } from '../../dominio/reserva';

export interface PedidoDePrecio extends Noches {
  readonly tipoId: string;
  readonly personas: number;
  /** Del inventario, nunca de quien pide. */
  readonly capacidad: number;
}

export interface PrecioDeEstadia {
  readonly noches: readonly NocheVendida[];
  readonly total: Dinero;
}

/** Cuánto vale cada pedido con las tarifas de la sede activa, en el mismo orden. Lo cumple el módulo de tarifas. */
export interface PreciosDeEstadia {
  cotizar(
    contexto: ContextoEmpresa,
    pedidos: readonly PedidoDePrecio[],
  ): Promise<readonly Resultado<PrecioDeEstadia, ErrorPrecio>[]>;
}

export const PRECIOS_DE_ESTADIA = Symbol('PreciosDeEstadia');
