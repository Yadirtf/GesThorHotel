import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { LecturaDeCambio } from './cambio-de-estadia';
import type { EscrituraDeLlegada } from './llegadas';

/** Dentro de la transacción que tiene el turno de reservas de la sede. */
export interface EscrituraDeHabitacion
  extends
    Pick<EscrituraDeLlegada, 'deReserva' | 'marcas' | 'usadas' | 'ensuciar' | 'registrar'>,
    Pick<LecturaDeCambio, 'destino' | 'ocupadaPorOtra'> {
  /** Las dos a la vez: nadie las marca, vende, desactiva ni cambia de tipo hasta terminar. */
  retener(habitacionIds: readonly string[]): Promise<void>;
  numero(habitacionId: string): Promise<string>;
  /** Desde hoy. La base anota las noches que durmió en la que deja. */
  pasar(reservaId: string, version: number, habitacionId: string): Promise<void>;
}

/** Cambiar de habitación con el huésped adentro (#103). */
export interface RepositorioCambioHabitacion {
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeHabitacion) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}

export const REPOSITORIO_CAMBIO_HABITACION = Symbol('RepositorioCambioHabitacion');
