import type { Dinero, Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  calcularEstadia,
  type ErrorEstadia,
  type Estadia,
  type PedidoEstadia,
} from '../dominio/calcular-estadia';
import { porNombre, precioConPlan } from '../dominio/plan';
import type { Plan } from '../dominio/tarifario';
import type { RepositorioTarifas } from './puertos/tarifario';

/** Noches con un mínimo para quien entra en ellas (#79): primera y última, ambas incluidas. */
export interface NochesConMinimo {
  readonly desde: Fecha;
  readonly hasta: Fecha;
  readonly minimo: number;
}

export interface EstadiasCotizadas {
  readonly precios: readonly Resultado<Estadia, ErrorEstadia>[];
  readonly minimos: readonly NochesConMinimo[];
  /** Los que se pueden ofrecer, por nombre. */
  readonly planes: readonly Plan[];
}

/** De quién es la cotización: decide qué planes se le ofrecen además de los de todos. */
export type ParaQuien =
  /** Quien va a reservar; null: no viene por una empresa. */
  | { readonly companiaId: string | null }
  /** Una reserva ya vendida: conserva su plan aunque sea de un convenio que cambió. */
  | { readonly planId: string | null };

/** Cuánto vale cada pedido en la sede activa, en el mismo orden, y las estancias mínimas y los planes. Lo usa la reserva (#80). */
export class CotizarEstadias {
  constructor(private readonly tarifas: RepositorioTarifas) {}

  /** Lee las tarifas una sola vez: todos los pedidos usan los mismos precios. */
  async cotizar(
    contexto: ContextoEmpresa,
    pedidos: readonly PedidoEstadia[],
    para: ParaQuien,
  ): Promise<EstadiasCotizadas> {
    if (pedidos.length === 0) return { precios: [], minimos: [], planes: [] };
    const vendida = 'planId' in para;
    const tarifario = await this.tarifas.leer(contexto, vendida ? null : para.companiaId);
    const suyo = vendida ? para.planId : tarifario.convenio;
    return {
      precios: pedidos.map((pedido) => calcularEstadia(pedido, tarifario)),
      minimos: tarifario.temporadas.flatMap(({ desde, hasta, estanciaMinima: minimo }) =>
        minimo === null ? [] : [{ desde, hasta, minimo }],
      ),
      planes: porNombre(tarifario.planes.filter((p) => !p.convenio || p.planId === suyo)),
    };
  }

  /** Lo que vale con ese plan una noche que sin él vale `noche`. */
  conPlan(noche: Dinero, plan: Plan, personas: number): Dinero {
    return precioConPlan(noche, plan, personas);
  }
}
