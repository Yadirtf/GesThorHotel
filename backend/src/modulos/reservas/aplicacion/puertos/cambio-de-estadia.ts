import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { Lugar } from '../../dominio/cambio-estadia';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { NocheVendida } from '../../dominio/reserva';
import type { ReservaConCondiciones } from './reservas';

export interface ReservaParaCambiar extends ReservaConCondiciones {
  readonly lugar: Lugar;
  /** Desde cuándo está en su habitación, si cambió con el check-in hecho (#103). */
  readonly habitacionDesde: Fecha | null;
  /** Con el precio con que se vendió cada una. */
  readonly noches: readonly NocheVendida[];
  /** Sube con cada cambio. */
  readonly version: number;
}

/** Una habitación activa a la que se podría pasar. */
export interface Destino {
  readonly numero: string;
  readonly tipoId: string;
  readonly capacidad: number;
  /** Hoy no se puede usar (#81). */
  readonly fueraDeServicio: boolean;
}

export interface LecturaDeCambio {
  paraCambiar(reservaId: string): Promise<ReservaParaCambiar | null>;
  /** null si está inactiva, es de otra sede o no existe. Al cambiar, además se retiene como está. */
  destino(habitacionId: string): Promise<Destino | null>;
  /** Si otra reserva ocupa esa habitación alguna de esas noches. */
  ocupadaPorOtra(reservaId: string, lugar: Lugar, hoy: Fecha): Promise<boolean>;
}

export interface CambioDeEstadia {
  readonly reservaId: string;
  readonly lugar: Lugar;
  /** La que se leyó en esta misma transacción. */
  readonly version: number;
  readonly agregadas: readonly NocheVendida[];
  readonly quitadas: readonly Fecha[];
}

/** Dentro de la transacción que tiene el turno de reservas de la sede. */
export interface EscrituraDeCambio extends LecturaDeCambio {
  /** false si la sede está desactivada. */
  retenerSede(): Promise<boolean>;
  mover(cambio: CambioDeEstadia): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

/** Mover una reserva o cambiarle las fechas (#85). */
export interface RepositorioCambios {
  leer<T>(contexto: ContextoEmpresa, trabajo: (l: LecturaDeCambio) => Promise<T>): Promise<T>;
  cambiar<T, E>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeCambio) => Promise<Resultado<T, E>>,
  ): Promise<Resultado<T, E | ErrorReserva>>;
}

export const REPOSITORIO_CAMBIOS = Symbol('RepositorioCambios');
