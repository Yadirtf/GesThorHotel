import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorLimpieza } from '../../dominio/errores-limpieza';
import type { HabitacionPorRepartir } from '../../dominio/reparto';

export interface Situacion {
  /** Quien durmió ahí sale hoy, o sigue. */
  readonly situacion: 'sale' | 'sigue';
  /** Y ya se fue. */
  readonly yaSalio: boolean;
}

/** Lo del día que ya entró al reparto. */
export interface DiaDeLimpieza {
  readonly habitaciones: readonly HabitacionPorRepartir[];
  readonly ocupacion: ReadonlyMap<string, Situacion>;
  /** Quién la tiene, o null si se la quitaron. Sin entrada: no ha entrado hoy. */
  readonly asignaciones: ReadonlyMap<string, string | null>;
}

/** Pisos y habitaciones, en el orden en que se recorren. */
export interface TableroDeLimpieza extends DiaDeLimpieza {
  readonly pisos: readonly { readonly pisoId: string; readonly nombre: string }[];
}

export interface CambiosTarea {
  /** Con `cambioId`, esa marca queda reconocible si se vuelve a enviar. */
  marcar(
    ids: readonly string[],
    estado: HabitacionPorRepartir['estado'],
    cambioId?: string,
  ): Promise<void>;
  registrar(eventos: readonly EventoDominio[]): Promise<void>;
}
export interface CambiosReparto extends CambiosTarea {
  asignar(
    cambios: readonly { readonly habitacionId: string; readonly miembroId: string | null }[],
  ): Promise<void>;
}
/** Una habitación retenida y quién la tiene ese día; null si no está activa en la sede. */
export type TareaRetenida = HabitacionPorRepartir & { readonly miembroId: string | null };

/** El reparto de la sede activa (#89, ADR-0025). */
export interface RepositorioReparto {
  leer(contexto: ContextoEmpresa, dia: Fecha): Promise<TableroDeLimpieza>;
  /** De una en una por sede. `dia` trae solo esas habitaciones, retenidas; un fallo no guarda nada. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    dia: Fecha,
    ids: readonly string[],
    trabajo: (cambios: CambiosReparto, dia: DiaDeLimpieza) => Promise<Resultado<T, ErrorLimpieza>>,
  ): Promise<Resultado<T, ErrorLimpieza>>;
  /** Solo espera a quien esté cambiando esa misma habitación, también si la están repartiendo. */
  cambiarTarea<T>(
    contexto: ContextoEmpresa,
    dia: Fecha,
    habitacionId: string,
    trabajo: (
      cambios: CambiosTarea,
      tarea: TareaRetenida | null,
    ) => Promise<Resultado<T, ErrorLimpieza>>,
  ): Promise<Resultado<T, ErrorLimpieza>>;
}

export const REPOSITORIO_REPARTO = Symbol('RepositorioReparto');
