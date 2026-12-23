import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { Orden, OrdenNueva } from '../../dominio/orden';
import type { EstadoOrden, ModoPago, Transaccion } from '../../dominio/pago';

export interface PagoNuevo {
  readonly referencia: string;
  readonly modo: ModoPago;
  readonly creadoEn: Date;
  readonly venceEn: Date;
}

/** Lo que se puede hacer con la orden bloqueada: dos pestañas o dos avisos van uno detrás del otro. */
export interface CambiosOrden {
  readonly orden: Orden;
  abrirPago(pago: PagoNuevo): Promise<void>;
  resolverPago(transaccion: Transaccion): Promise<void>;
  cambiarEstado(estado: EstadoOrden): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioOrdenes {
  /** La orden con ese id: la que se acaba de crear o la que ya estaba, sin tocarla. */
  crear(contexto: ContextoEmpresa, orden: OrdenNueva): Promise<Orden>;
  leer(contexto: ContextoEmpresa, ordenId: string): Promise<Orden | null>;
  /** null si la orden no existe en la empresa. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    ordenId: string,
    trabajo: (cambios: CambiosOrden) => Promise<T>,
  ): Promise<T | null>;
}
export const REPOSITORIO_ORDENES = Symbol('RepositorioOrdenes');
