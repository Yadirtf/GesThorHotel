import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  calcularEstadia,
  type ErrorEstadia,
  type Estadia,
  type PedidoEstadia,
} from '../dominio/calcular-estadia';
import type { RepositorioTarifas } from './puertos/tarifario';

/** Cuánto vale cada pedido en la sede activa, en el mismo orden. Lo usa la reserva (#80). */
export class CotizarEstadias {
  constructor(private readonly tarifas: RepositorioTarifas) {}

  /** Lee las tarifas una sola vez: todos los pedidos usan los mismos precios. */
  async cotizar(
    contexto: ContextoEmpresa,
    pedidos: readonly PedidoEstadia[],
  ): Promise<readonly Resultado<Estadia, ErrorEstadia>[]> {
    if (pedidos.length === 0) return [];
    const tarifario = await this.tarifas.leer(contexto);
    return pedidos.map((pedido) => calcularEstadia(pedido, tarifario));
  }
}
