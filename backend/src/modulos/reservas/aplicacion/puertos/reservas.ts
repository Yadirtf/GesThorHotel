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

/** Lo que se muestra de una reserva en el historial de un huésped (#84). */
export type ReservaPasada = Pick<
  Reserva,
  'reservaId' | 'numero' | 'entrada' | 'salida' | 'tipoId' | 'total' | 'cancelacion'
> & { readonly sedeId: string };

/** La reserva y las condiciones con que se vendió. */
export interface ReservaConCondiciones {
  readonly reserva: Reserva;
  /** El número de su política. */
  readonly politica: number;
  readonly condiciones: Condiciones;
}

export interface ReservasCreadas {
  /** El de cada reserva, por su id. */
  readonly numeros: ReadonlyMap<string, number>;
  readonly politica: number;
}

export function numeroDe(numeros: ReadonlyMap<string, number>, reservaId: string): number {
  const numero = numeros.get(reservaId);
  if (numero === undefined) throw new Error('La reserva no devolvió su número');
  return numero;
}

/** Dentro de la transacción que tiene el turno de reservas de la sede: lo que se lee no cambia hasta confirmar. */
export interface CambiosReservas {
  leer(reservaId: string): Promise<Reserva | null>;
  /** La habitación en que quedó. */
  habitacionDe(reservaId: string): Promise<string | null>;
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
  /** Reservas, estadías y noches, con los números que siguen y la política vigente. */
  crear(reservas: readonly ReservaNueva[], grupoId: string | null): Promise<ReservasCreadas>;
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
  /** La de ese id en la sede activa. */
  porId(contexto: ContextoEmpresa, reservaId: string): Promise<Reserva | null>;
  /** Las de esos ids en la sede activa, sin un orden. */
  varias(contexto: ContextoEmpresa, reservaIds: readonly string[]): Promise<readonly Reserva[]>;
  /** Las de ese huésped, o donde se alojó, en las sedes permitidas del contexto, de la entrada más reciente a la más antigua. */
  deHuesped(
    contexto: ContextoEmpresa,
    huespedId: string,
    maximo: number,
  ): Promise<readonly ReservaPasada[]>;
  paraCancelar(contexto: ContextoEmpresa, reservaId: string): Promise<ReservaConCondiciones | null>;
  /** Las ventas de una sede van de una en una; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosReservas) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}

export const REPOSITORIO_RESERVAS = Symbol('RepositorioReservas');
