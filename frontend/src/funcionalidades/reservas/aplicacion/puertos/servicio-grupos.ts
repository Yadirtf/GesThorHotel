import type { Resultado } from '@gesthor/dominio';

import type {
  ErrorGrupo,
  GrupoCompleto,
  Grupos,
  PedidoAlGrupo,
  PedidoGrupo,
} from '../../dominio/grupo';
import type { ErrorBuscar, Respuesta } from '../../dominio/reserva';

/** Vender y ver varias habitaciones juntas (#93). */
export interface ServicioGrupos {
  /** Repetir el mismo pedido devuelve el mismo grupo. */
  readonly crearGrupo: (pedido: PedidoGrupo) => Promise<Resultado<GrupoCompleto, ErrorGrupo>>;
  readonly agregarAlGrupo: (
    grupoId: string,
    pedido: PedidoAlGrupo,
  ) => Promise<Resultado<GrupoCompleto, ErrorGrupo>>;
  /** Los que no han terminado; primero el que entra antes. */
  readonly grupos: () => Respuesta<Grupos>;
  readonly grupo: (grupoId: string) => Promise<Resultado<GrupoCompleto, ErrorBuscar>>;
}
