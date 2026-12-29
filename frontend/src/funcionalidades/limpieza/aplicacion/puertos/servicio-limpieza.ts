import type { EstadoLimpieza, Respuesta, Tablero } from '../../dominio/estado-limpieza';
import type { Marca } from '../../dominio/marcas';
import type { MisTareas } from '../../dominio/reparto';

export interface ServicioLimpieza {
  readonly consultar: () => Respuesta<Tablero>;
  /** `estadoVisto` es el que tenía a la vista quien la marca. Repetirlo no cambia nada. */
  readonly cambiar: (
    habitacionId: string,
    estado: EstadoLimpieza,
    estadoVisto: EstadoLimpieza,
  ) => Respuesta<undefined>;
  /** Solo las de quien pregunta, hoy. */
  readonly misTareas: () => Respuesta<MisTareas>;
  /** Repetirla no la aplica dos veces. */
  readonly marcarTarea: (marca: Marca) => Respuesta<undefined>;
}
