import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { Noches } from '../../dominio/noches';
import type { DatosReserva, NocheVendida, Reserva } from '../../dominio/reserva';

export interface ReservaNueva extends DatosReserva {
  readonly reservaId: string;
  readonly habitacionId: string;
  readonly noches: readonly NocheVendida[];
}

/** Dentro de la transacción que tiene el turno de reservas de la sede: lo que se lee no cambia hasta confirmar. */
export interface CambiosReservas {
  leer(reservaId: string): Promise<Reserva | null>;
  /** false si la sede está desactivada. Si no, nadie la desactiva hasta terminar. */
  retenerSede(): Promise<boolean>;
  /** Habitaciones activas del tipo, por número; ninguna si el tipo no es de la sede. */
  retenerActivas(tipoId: string): Promise<readonly string[]>;
  /** Habitaciones con alguna de esas noches ocupada. */
  ocupadas(noches: Noches): Promise<ReadonlySet<string>>;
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
  /** Las ventas de una sede van de una en una; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosReservas) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}

export const REPOSITORIO_RESERVAS = Symbol('RepositorioReservas');
