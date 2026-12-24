import type { Dinero, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { ErrorPrecio } from '../../dominio/errores-reserva';
import type { NochesConMinimo } from '../../dominio/estancia-minima';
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

/** Otra forma de cobrar las mismas noches (#79): se elige al reservar. */
export interface PlanOfrecido {
  readonly planId: string;
  readonly nombre: string;
  readonly suplemento: Dinero | null;
  readonly descuento: number | null;
  readonly noReembolsable: boolean;
  /** Solo de la empresa por la que viene (#92). */
  readonly convenio: boolean;
}

/** Qué planes entran, además de los de todos: el de la empresa por la que viene, o el que ya se le vendió. */
export type ParaQuien = { readonly companiaId: string | null } | { readonly planId: string | null };

export interface EstadiasCotizadas {
  /** En el mismo orden de los pedidos. */
  readonly precios: readonly Resultado<PrecioDeEstadia, ErrorPrecio>[];
  readonly minimos: readonly NochesConMinimo[];
  readonly planes: readonly PlanOfrecido[];
}

/** Cuánto vale cada pedido con las tarifas de la sede activa sus estancias mínimas y sus planes. Lo cumple el módulo de tarifas. */
export interface PreciosDeEstadia {
  cotizar(
    contexto: ContextoEmpresa,
    pedidos: readonly PedidoDePrecio[],
    para: ParaQuien,
  ): Promise<EstadiasCotizadas>;
  /** Lo que vale con ese plan una noche que sin él vale `noche`. */
  conPlan(noche: Dinero, plan: PlanOfrecido, personas: number): Dinero;
}

export const PRECIOS_DE_ESTADIA = Symbol('PreciosDeEstadia');
