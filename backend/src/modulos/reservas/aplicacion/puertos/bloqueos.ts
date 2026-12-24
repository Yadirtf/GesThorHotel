import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { Bloqueo, BloqueoConHabitaciones, HabitacionApartada } from '../../dominio/bloqueo';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { Responsable } from '../../dominio/grupo';
import type { CambiosGrupos } from './grupos';

/** Dentro de la transacción que tiene el turno de reservas de la sede: lo que se lee no cambia hasta confirmar. */
export interface CambiosBloqueos extends Pick<
  CambiosGrupos,
  | 'leer'
  | 'leerBloqueo'
  | 'retenerSede'
  | 'retenerActivas'
  | 'ocupadas'
  | 'fueraDeServicio'
  | 'crearGrupo'
> {
  /** Los que siguen apartados ese día, en la sede y en el grupo. */
  contarVivos(
    grupoId: string,
    hoy: Fecha,
  ): Promise<{ readonly enSede: number; readonly enGrupo: number }>;
  crear(
    bloqueo: Omit<Bloqueo, 'soltado'>,
    habitaciones: readonly Omit<HabitacionApartada, 'confirmada'>[],
  ): Promise<void>;
  /** La base no deja cambiar uno que ya se liberó. */
  cambiar(bloqueoId: string, cambio: Pick<Bloqueo, 'hasta' | 'soltado'>): Promise<void>;
  registrar(eventos: readonly EventoDominio[]): Promise<void>;
}

export interface RepositorioBloqueos {
  /** Quien responde por el grupo de ese bloqueo; null si no existe. */
  responsableDe(contexto: ContextoEmpresa, bloqueoId: string): Promise<Responsable | null>;
  /** Los del grupo que siguen apartados ese día; primero el que entra antes. */
  vivosDe(
    contexto: ContextoEmpresa,
    grupoId: string,
    hoy: Fecha,
  ): Promise<readonly BloqueoConHabitaciones[]>;
  /** Usa el mismo turno de las ventas; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosBloqueos) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}

export const REPOSITORIO_BLOQUEOS = Symbol('RepositorioBloqueos');
