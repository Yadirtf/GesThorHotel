import type { Resultado } from '@gesthor/dominio';

import type {
  DatosHabitacion,
  DatosTipo,
  ErrorInventario,
  Habitacion,
  Inventario,
  Lote,
  Piso,
  TipoHabitacion,
} from '../../dominio/inventario';

type Respuesta<T> = Promise<Resultado<T, ErrorInventario>>;

/** El inventario de la sede en la que se trabaja. */
export interface ServicioInventario {
  readonly consultar: () => Respuesta<Inventario>;
  readonly agregar: (lote: Lote) => Respuesta<readonly Habitacion[]>;
  readonly editarHabitacion: (
    habitacionId: string,
    cambios: Partial<DatosHabitacion>,
  ) => Respuesta<Habitacion>;
  readonly cambiarEstado: (habitacionId: string, estado: Habitacion['estado']) => Respuesta<void>;
  readonly eliminarHabitacion: (habitacionId: string) => Respuesta<void>;
  readonly renombrarPiso: (pisoId: string, nombre: string) => Respuesta<Piso>;
  readonly eliminarPiso: (pisoId: string) => Respuesta<void>;
  readonly crearTipo: (tipo: TipoHabitacion) => Respuesta<TipoHabitacion>;
  readonly editarTipo: (tipoId: string, cambios: Partial<DatosTipo>) => Respuesta<TipoHabitacion>;
  readonly eliminarTipo: (tipoId: string) => Respuesta<void>;
}
