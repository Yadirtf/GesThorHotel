import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { Orden, OrdenNueva } from '../../dominio/orden';
import type { EstadoOrden, ModoPago, Transaccion } from '../../dominio/pago';
import type { Vigencia } from '../../dominio/vigencia';

export interface PagoNuevo {
  readonly referencia: string;
  readonly modo: ModoPago;
  readonly creadoEn: Date;
  readonly venceEn: Date;
}

/** Lo que impide pagar o activar una orden: otra de la misma empresa. */
export interface OtrasOrdenes {
  /** Hay un plan pagado que cubre ese día o uno posterior. */
  readonly conPlan: boolean;
  /** Hay un pago en proceso, o un enlace que todavía sirve. */
  readonly conPagoVivo: boolean;
}

/** Con las órdenes de la empresa bloqueadas: dos pestañas, dos avisos o dos planes van uno detrás del otro. */
export interface CambiosOrden {
  readonly orden: Orden;
  otras(modo: ModoPago, ahora: Date): Promise<OtrasOrdenes>;
  abrirPago(pago: PagoNuevo): Promise<void>;
  resolverPago(transaccion: Transaccion): Promise<void>;
  cambiarEstado(estado: EstadoOrden, vigencia: Vigencia | null): Promise<void>;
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
