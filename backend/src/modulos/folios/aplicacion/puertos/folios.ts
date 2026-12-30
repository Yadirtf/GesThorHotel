import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorFolio } from '../../dominio/errores-folio';
import type { Integracion } from '../../dominio/factura';
import type { Cierre, Cuenta } from '../../dominio/folio';
import type { PosicionEnSede } from '../../dominio/lo-que-paga-una-empresa';
import type { Movimiento, MovimientoNuevo } from '../../dominio/movimiento';
import type { RepartoDeCargo, Repartos } from '../../dominio/reparto';
import type { HabitacionQueSeDeja } from '../../dominio/salida';
import type { CreditoDisponible, Traslado, TrasladoNuevo } from '../../dominio/traslado';

export interface CuentaConMovimientos {
  readonly cuenta: Cuenta;
  /** Del más antiguo al más nuevo. */
  readonly movimientos: readonly Movimiento[];
  /** Quién paga cada cargo. */
  readonly repartos: Repartos;
  /** Lo que pasó a deber una empresa (#101), del más antiguo al más nuevo. */
  readonly traslados: readonly Traslado[];
  /** Si las facturas se pueden pedir desde aquí. */
  readonly integracion: Integracion;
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
  /** El de ese id en la sede, sea de la reserva que sea. */
  traslado(id: string): Promise<Traslado | null>;
  /** Con la empresa bloqueada en todo el hotel: hasta terminar, nadie le pasa otra cuenta ni la archiva. */
  retenerCredito(companiaId: string): Promise<CreditoDisponible | null>;
  /** Lo que esa empresa debe, se le ha pasado y ha retenido en la sede activa. */
  posicionEnSede(companiaId: string): Promise<PosicionEnSede>;
  trasladar(traslado: TrasladoNuevo): Promise<Traslado>;
  /** De qué reserva de la sede es ese check-out, vigente o deshecho (#102). */
  reservaDeSalida(salidaId: string): Promise<string | null>;
  cerrar(
    reservaId: string,
    salidaId: string,
  ): Promise<HabitacionQueSeDeja & { readonly cierre: Cierre }>;
  /** Se va ese día: las noches desde ahí se quitan y vuelven a la venta. */
  acortar(reservaId: string, salida: Fecha): Promise<void>;
  /** null: otra persona ya está en la habitación. */
  reabrir(reservaId: string): Promise<HabitacionQueSeDeja | null>;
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
