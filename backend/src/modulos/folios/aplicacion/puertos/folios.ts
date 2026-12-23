import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorFolio } from '../../dominio/errores-folio';
import type { Cuenta } from '../../dominio/folio';
import type { Movimiento, MovimientoNuevo } from '../../dominio/movimiento';

export interface CuentaConMovimientos {
  readonly cuenta: Cuenta;
  /** Del más antiguo al más nuevo. */
  readonly movimientos: readonly Movimiento[];
}

/** Con el turno de ventas de la sede: hasta terminar, nadie cobra, mueve ni cancela esa reserva. */
export interface CambiosFolio {
  retener(reservaId: string): Promise<CuentaConMovimientos | null>;
  /** El de ese id en la sede, sea de la reserva que sea. */
  movimiento(id: string): Promise<Movimiento | null>;
  anotar(movimiento: MovimientoNuevo): Promise<Movimiento>;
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
