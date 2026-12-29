import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorInventario } from '../../dominio/errores-inventario';
import type {
  EstadoHabitacion,
  Habitacion,
  Inventario,
  Piso,
  TipoHabitacion,
} from '../../dominio/inventario';

/** Escrituras dentro de la transacción que tiene bloqueado el inventario de la sede activa. */
export interface CambiosInventario {
  crearPisos(pisos: readonly Piso[]): Promise<void>;
  renombrarPiso(piso: Piso): Promise<void>;
  eliminarPiso(pisoId: string): Promise<void>;
  crearTipo(tipo: TipoHabitacion): Promise<void>;
  actualizarTipo(tipo: TipoHabitacion): Promise<void>;
  eliminarTipo(tipoId: string): Promise<void>;
  crearHabitaciones(habitaciones: readonly Habitacion[]): Promise<void>;
  actualizarHabitacion(habitacion: Habitacion): Promise<void>;
  cambiarEstado(habitacionId: string, estado: EstadoHabitacion): Promise<void>;
  /** Si se había dejado limpia, vuelve a estar sucia (#81). Una marca hecha antes sin señal ya no vale (ADR-0038). */
  olvidarLimpieza(habitacionId: string): Promise<void>;
  eliminarHabitacion(habitacionId: string): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioInventario {
  /** Solo la sede activa, aunque la persona entre a varias. */
  leer(contexto: ContextoEmpresa): Promise<Inventario>;
  /**
   * Los cambios de una sede van de uno en uno: `trabajo` recibe el inventario leído con el bloqueo tomado. Si
   * falla, no queda nada escrito. Un choque de la base vuelve como error del inventario.
   */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (
      cambios: CambiosInventario,
      actual: Inventario,
    ) => Promise<Resultado<T, ErrorInventario>>,
  ): Promise<Resultado<T, ErrorInventario>>;
}

export const REPOSITORIO_INVENTARIO = Symbol('RepositorioInventario');
