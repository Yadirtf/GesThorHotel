import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  calcularEstadia,
  type ErrorEstadia,
  type Estadia,
  type PedidoEstadia,
} from '../dominio/calcular-estadia';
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
}

/** Cuánto vale cada pedido en la sede activa, en el mismo orden, y las estancias mínimas. Lo usa la reserva (#80). */
export class CotizarEstadias {
  constructor(private readonly tarifas: RepositorioTarifas) {}

  /** Lee las tarifas una sola vez: todos los pedidos usan los mismos precios. */
  async cotizar(
    contexto: ContextoEmpresa,
    pedidos: readonly PedidoEstadia[],
  ): Promise<EstadiasCotizadas> {
    if (pedidos.length === 0) return { precios: [], minimos: [] };
    const tarifario = await this.tarifas.leer(contexto);
    return {
      precios: pedidos.map((pedido) => calcularEstadia(pedido, tarifario)),
      minimos: tarifario.temporadas.flatMap(({ desde, hasta, estanciaMinima: minimo }) =>
        minimo === null ? [] : [{ desde, hasta, minimo }],
      ),
    };
  }
}
