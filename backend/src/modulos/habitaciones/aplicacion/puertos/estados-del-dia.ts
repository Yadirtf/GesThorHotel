import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorInventario } from '../../dominio/errores-inventario';
import type { EstadoDelDia } from '../../dominio/estado-del-dia';
import type { EstadoHabitacion, Habitacion, Piso } from '../../dominio/inventario';

/** Lo guardado en la sede activa, sin orden. Una habitación sin marcar no está en `estados`. */
export interface EstadosDeLaSede {
  readonly pisos: readonly Piso[];
  /** Solo las activas. */
  readonly habitaciones: readonly Pick<Habitacion, 'habitacionId' | 'numero' | 'pisoId'>[];
  readonly estados: readonly { readonly habitacionId: string; readonly estado: EstadoDelDia }[];
}

/** La habitación retenida: nadie más la marca, desactiva ni vende hasta terminar. */
export interface HabitacionRetenida {
  readonly numero: string;
  readonly inventario: EstadoHabitacion;
  /** null: nadie la ha marcado. */
  readonly estado: EstadoDelDia | null;
  /** null: nadie la ha marcado, o fue antes de que se anotara la hora. */
  readonly marcadaEn: Date | null;
}

export interface CambiosEstado {
  guardar(estado: EstadoDelDia): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioEstados {
  leer(contexto: ContextoEmpresa): Promise<EstadosDeLaSede>;
  /** `trabajo` recibe null si no es una habitación de la sede activa. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    habitacionId: string,
    trabajo: (
      cambios: CambiosEstado,
      actual: HabitacionRetenida | null,
    ) => Promise<Resultado<T, ErrorInventario>>,
  ): Promise<Resultado<T, ErrorInventario>>;
}

export const REPOSITORIO_ESTADOS = Symbol('RepositorioEstados');
