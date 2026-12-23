import type { Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { TipoConHabitaciones } from '../../dominio/disponibilidad';
import type { Noches } from '../../dominio/noches';
import type { Ocupacion } from '../../dominio/otras-fechas';

/** Las noches ocupadas de la sede activa. Se escriben con la reserva (`RepositorioReservas`). */
export interface RepositorioEstadias {
  /** Lo que hay en la sede y lo ocupado en esas noches (hoy, también lo que está fuera de servicio), en la misma transacción. */
  leer(
    contexto: ContextoEmpresa,
    noches: Noches,
    hoy: Fecha,
  ): Promise<{
    readonly tipos: readonly TipoConHabitaciones[];
    readonly ocupadas: ReadonlySet<string>;
  }>;
  /** Cada estadía que toca alguna noche de la ventana, y lo que está fuera de servicio si toca hoy. */
  ocupaciones(
    contexto: ContextoEmpresa,
    ventana: Noches,
    hoy: Fecha,
  ): Promise<readonly Ocupacion[]>;
}

export const REPOSITORIO_ESTADIAS = Symbol('RepositorioEstadias');
