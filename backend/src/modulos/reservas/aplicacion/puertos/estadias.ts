import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { TipoConHabitaciones } from '../../dominio/disponibilidad';
import type { ErrorDisponibilidad } from '../../dominio/errores-disponibilidad';
import type { Noches } from '../../dominio/noches';

export interface Estadia extends Noches {
  readonly estadiaId: string;
  readonly habitacionId: string;
}

/** Dentro de la transacción que tiene el turno de reservas de la sede: lo que se lee no cambia hasta confirmar. */
export interface CambiosEstadias {
  /** Habitaciones activas del tipo, por número; ninguna si el tipo no es de la sede. */
  retenerActivas(tipoId: string): Promise<readonly string[]>;
  /** Habitaciones con alguna de esas noches ocupada. */
  ocupadas(noches: Noches): Promise<ReadonlySet<string>>;
  crear(estadia: Estadia): Promise<void>;
}

export interface RepositorioEstadias {
  /** Lo que hay en la sede activa y lo ocupado en esas noches, en la misma transacción. */
  leer(
    contexto: ContextoEmpresa,
    noches: Noches,
  ): Promise<{
    readonly tipos: readonly TipoConHabitaciones[];
    readonly ocupadas: ReadonlySet<string>;
  }>;
  /** Las ventas de una sede van de una en una; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosEstadias) => Promise<Resultado<T, ErrorDisponibilidad>>,
  ): Promise<Resultado<T, ErrorDisponibilidad>>;
}

export const REPOSITORIO_ESTADIAS = Symbol('RepositorioEstadias');
