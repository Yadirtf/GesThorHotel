import type { EstadoLimpieza, Respuesta, Tablero } from '../../dominio/estado-limpieza';

export interface ServicioLimpieza {
  readonly consultar: () => Respuesta<Tablero>;
  /** `estadoVisto` es el que tenía a la vista quien la marca. Repetirlo no cambia nada. */
  readonly cambiar: (
    habitacionId: string,
    estado: EstadoLimpieza,
    estadoVisto: EstadoLimpieza,
  ) => Respuesta<undefined>;
}
