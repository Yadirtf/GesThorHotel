import type { Dinero } from '@gesthor/dominio';

import type {
  MiCaja,
  PaginaTurnos,
  PedidoDeCierre,
  Respuesta,
  RespuestaDeCierre,
  TurnoCaja,
} from '../../dominio/caja';
import type { ServicioInformeCaja } from './servicio-informe-caja';

/** Lo que la app necesita de la API para la caja. Repetir un pedido no abre ni cierra dos veces. */
export interface ServicioCaja {
  readonly mia: () => Respuesta<MiCaja>;
  readonly abrir: (pedido: {
    readonly turnoId: string;
    readonly base: Dinero;
  }) => Respuesta<MiCaja>;
  readonly cerrar: (pedido: PedidoDeCierre) => Respuesta<RespuestaDeCierre>;
  readonly turno: (turnoId: string) => Respuesta<TurnoCaja>;
  readonly turnos: (consulta: {
    readonly estado: 'abiertas' | 'cerradas';
    readonly cursor?: string;
  }) => Respuesta<PaginaTurnos>;
  readonly informe: ServicioInformeCaja;
}
