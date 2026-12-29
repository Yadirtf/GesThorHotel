import type { Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Grupo } from '../../dominio/grupo';
import type { Noches } from '../../dominio/noches';
import type { Ventana } from '../../dominio/ventana-calendario';

export interface HabitacionDelCalendario {
  readonly habitacionId: string;
  readonly numero: string;
  /** null: el hotel no trabaja por pisos. */
  readonly pisoId: string | null;
  readonly tipoId: string;
  /** Cómo está hoy; null si está fuera del inventario. */
  readonly estado: 'sucia' | 'limpia' | 'inspeccionada' | 'fuera-de-servicio' | null;
}

/** Lo que hay en la sede, ya en orden. Lo dice el módulo de habitaciones. */
export interface PlanoDeLaSede {
  readonly pisos: readonly { readonly pisoId: string; readonly nombre: string }[];
  readonly tipos: readonly {
    readonly tipoId: string;
    readonly nombre: string;
    readonly capacidad: number;
  }[];
  readonly habitaciones: readonly HabitacionDelCalendario[];
}

/** Una reserva en su habitación, con lo que se pinta en el calendario (#85). */
export interface EstadiaEnCalendario extends Noches {
  readonly habitacionId: string;
  readonly reservaId: string;
  readonly numero: number;
  /** Sube cada vez que se mueve o cambia de fechas. */
  readonly version: number;
  /** Quien se aloja o, si no ha llegado, a nombre de quién está. */
  readonly huespedId: string | null;
  /** Ya se hizo el check-in (#98). */
  readonly alojado: boolean;
  /** Desde qué día está en esta habitación, si antes estuvo en otra (#103). */
  readonly habitacionDesde: Fecha | null;
  /** Ya se hizo el check-out. */
  readonly yaSalio: boolean;
  /** null: es una reserva suelta (#93). */
  readonly grupo: Grupo | null;
  readonly personas: number;
  /** El tipo que se le vendió: puede no ser el de la habitación. */
  readonly tipoId: string;
}

/** Una habitación apartada para un grupo, sin vender (#93). */
export interface ApartadaEnCalendario extends Noches {
  readonly habitacionId: string;
  readonly bloqueoId: string;
  readonly grupo: Grupo;
  /** El último día en que sigue apartada. */
  readonly hasta: Fecha;
}

/** Una habitación donde durmió alguien antes de pasar a otra (#103). Su estadía viene siempre en la misma lectura. */
export interface DejadaEnCalendario {
  readonly habitacionId: string;
  readonly reservaId: string;
  readonly desde: Fecha;
  readonly hasta: Fecha;
}

export interface LecturaCalendario extends PlanoDeLaSede {
  readonly dejadas: readonly DejadaEnCalendario[];
  /** Lo que ese día sigue apartado. */
  readonly apartadas: readonly ApartadaEnCalendario[];
  readonly estadias: readonly EstadiaEnCalendario[];
}

export interface RepositorioCalendario {
  /** Lo que hay en la sede activa y sus reservas en pie que tocan la ventana, en la misma transacción. */
  leer(contexto: ContextoEmpresa, ventana: Ventana, hoy: Fecha): Promise<LecturaCalendario>;
}

export const REPOSITORIO_CALENDARIO = Symbol('RepositorioCalendario');
