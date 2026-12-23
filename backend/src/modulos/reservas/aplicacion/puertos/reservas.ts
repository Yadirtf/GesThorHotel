import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { Cancelacion, Condiciones } from '../../dominio/cancelacion';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { Noches } from '../../dominio/noches';
import type { DatosReserva, NocheVendida, Reserva } from '../../dominio/reserva';

export interface ReservaNueva extends DatosReserva {
  readonly reservaId: string;
  readonly habitacionId: string;
  readonly noches: readonly NocheVendida[];
  /** El día de la venta si el plan no es reembolsable. */
  readonly noReembolsableDesde: Fecha | null;
}

/** La reserva y las condiciones con que se vendió. */
export interface ReservaConCondiciones {
  readonly reserva: Reserva;
  /** El número de su política. */
  readonly politica: number;
  readonly condiciones: Condiciones;
}

/** Dentro de la transacción que tiene el turno de reservas de la sede: lo que se lee no cambia hasta confirmar. */
export interface CambiosReservas {
  leer(reservaId: string): Promise<Reserva | null>;
  paraCancelar(reservaId: string): Promise<ReservaConCondiciones | null>;
  /** Guarda por qué y cuánto, y suelta sus noches. */
  cancelar(reservaId: string, cancelacion: Cancelacion): Promise<void>;
  /** false si la sede está desactivada. Si no, nadie la desactiva hasta terminar. */
  retenerSede(): Promise<boolean>;
  /** Habitaciones activas del tipo, por número; ninguna si el tipo no es de la sede. */
  retenerActivas(tipoId: string): Promise<readonly string[]>;
  /** Habitaciones con alguna de esas noches ocupada, o fuera de servicio si toca hoy. */
  ocupadas(noches: Noches, hoy: Fecha): Promise<ReadonlySet<string>>;
  /** Las que hoy no se pueden usar (#81): para otro día se venden de últimas. Después de retenerlas. */
  fueraDeServicio(): Promise<ReadonlySet<string>>;
  /** Reserva, estadía y noches, con el número que sigue y la política vigente. */
  crear(reserva: ReservaNueva): Promise<{ readonly numero: number; readonly politica: number }>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioReservas {
  /** De la última creada a la primera, después de `antesDe` si viene. */
  ultimas(
    contexto: ContextoEmpresa,
    antesDe: number | null,
    maximo: number,
  ): Promise<readonly Reserva[]>;
  /** La de ese número en la sede activa. */
  porNumero(contexto: ContextoEmpresa, numero: number): Promise<Reserva | null>;
  paraCancelar(contexto: ContextoEmpresa, reservaId: string): Promise<ReservaConCondiciones | null>;
  /** Las ventas de una sede van de una en una; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosReservas) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}

export const REPOSITORIO_RESERVAS = Symbol('RepositorioReservas');
