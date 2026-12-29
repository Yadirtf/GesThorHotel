import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorFolio } from '../../dominio/errores-folio';
import type {
  PagoGuardado,
  PagoNuevo,
  PosicionEnSede,
} from '../../dominio/lo-que-paga-una-empresa';

/** Con el turno de las cuentas y las cajas de la sede: hasta terminar, nadie cobra ni cierra una caja en ella. */
export interface CambiosPagosCompania {
  /** Con la empresa bloqueada en todo el hotel. null: no existe en este hotel. */
  retenerEmpresa(companiaId: string): Promise<{ readonly archivada: boolean } | null>;
  /** El de ese id en la sede, sea de la empresa que sea. */
  pago(id: string): Promise<PagoGuardado | null>;
  enSede(companiaId: string): Promise<PosicionEnSede>;
  tieneCaja(): Promise<boolean>;
  /** Si entró a una caja de quien pide, abierta o ya cerrada. Una retención no entra a ninguna. */
  esDeSuCaja(pagoId: string): Promise<boolean>;
  /** Uno que anula pide además que la sede siga activa. */
  anotar(pago: PagoNuevo): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioPagosCompania {
  /** Si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosPagosCompania) => Promise<Resultado<T, ErrorFolio>>,
  ): Promise<Resultado<T, ErrorFolio>>;
}

export const REPOSITORIO_PAGOS_COMPANIA = Symbol('RepositorioPagosCompania');
