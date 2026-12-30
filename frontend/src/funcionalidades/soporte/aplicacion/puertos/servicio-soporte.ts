import type { AlCerrar, AlEntrar, PedidoDeVisita } from '../../dominio/visita';

export interface ServicioSoporte {
  readonly entrar: (pedido: PedidoDeVisita) => AlEntrar;
  /** Cerrar uno ya cerrado no hace nada. */
  readonly cerrar: (accesoId: string) => AlCerrar;
}
