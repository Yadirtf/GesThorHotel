import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorFolio } from '../../dominio/errores-folio';
import type { Cuenta } from '../../dominio/folio';
import type { Movimiento, MovimientoNuevo } from '../../dominio/movimiento';
import type { RepartoDeCargo, Repartos } from '../../dominio/reparto';

export interface CuentaConMovimientos {
  readonly cuenta: Cuenta;
  /** Del más antiguo al más nuevo. */
  readonly movimientos: readonly Movimiento[];
  /** Quién paga cada cargo. */
  readonly repartos: Repartos;
}

/** Con el turno de ventas de la sede: hasta terminar, nadie cobra, mueve ni cancela esa reserva. */
export interface CambiosFolio {
  retener(reservaId: string): Promise<CuentaConMovimientos | null>;
  /** El de ese id en la sede, sea de la reserva que sea. */
  movimiento(id: string): Promise<Movimiento | null>;
  /** Si quien pide tiene su caja abierta en la sede. */
  tieneCaja(): Promise<boolean>;
  /** Si ese renglón entró a una caja de quien pide, abierta o ya cerrada. */
  esDeSuCaja(movimientoId: string): Promise<boolean>;
  anotar(movimiento: MovimientoNuevo): Promise<Movimiento>;
  repartir(reservaId: string, version: number, cargos: readonly RepartoDeCargo[]): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioFolios {
  leer(contexto: ContextoEmpresa, reservaId: string): Promise<CuentaConMovimientos | null>;
  /** Si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosFolio) => Promise<Resultado<T, ErrorFolio>>,
  ): Promise<Resultado<T, ErrorFolio>>;
}

export const REPOSITORIO_FOLIOS = Symbol('RepositorioFolios');
