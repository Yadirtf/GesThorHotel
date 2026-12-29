import type { Fecha, Resultado } from '@gesthor/dominio';

import type { Reserva } from './reserva';
import type { HabitacionParaHoy } from './sin-reserva';

/** De una lista: escrito a mano podría traer datos de una persona. */
export const MOTIVOS_DE_CAMBIO = ['dano', 'lo-pidio', 'error-del-hotel'] as const;
export type MotivoDeCambio = (typeof MOTIVOS_DE_CAMBIO)[number];

/** A cuáles puede pasar quien ya está adentro (#103). */
export interface PreparacionDeCambio {
  readonly reserva: Reserva;
  readonly version: number;
  /** Donde está ahora. */
  readonly habitacion: Pick<HabitacionParaHoy, 'habitacionId' | 'numero' | 'tipoId'>;
  /** Libres hasta que se va y donde caben, también las que faltan por limpiar. */
  readonly libres: readonly HabitacionParaHoy[];
  readonly tipos: readonly { readonly tipoId: string; readonly nombre: string }[];
}

export interface PedidoDeHabitacion {
  readonly reservaId: string;
  readonly habitacionId: string;
  readonly versionVista: number;
  readonly motivo: MotivoDeCambio;
}

/** Con esto ya no se cambia de habitación, se elija la que se elija. */
const LO_IMPIDE = [
  'sale-hoy',
  'sin-llegada',
  'ya-salio',
  'ya-termino',
  'ya-no-activa',
  'no-encontrada',
] as const;
export type LoImpide = (typeof LO_IMPIDE)[number];

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no cambió nada. */
export type ErrorDeHabitacion =
  | LoImpide
  | 'sin-conexion'
  | 'inesperado'
  | 'ocupada'
  | 'no-esta-lista'
  | 'fuera-de-servicio'
  | 'no-disponible'
  | 'no-caben'
  | 'cambio-entretanto'
  | 'datos'
  | 'sin-permiso'
  | 'muy-seguido';
export type RespuestaDeHabitacion<T> = Promise<Resultado<T, ErrorDeHabitacion>>;

export const loImpide = (error: ErrorDeHabitacion | null): error is LoImpide =>
  (LO_IMPIDE as readonly (ErrorDeHabitacion | null)[]).includes(error);

/** Si el intento anterior quedó en duda, el permiso y el tope no la aclaran: la API los mira antes. */
export const sigueSinSaberse = (error: ErrorDeHabitacion, habiaDuda: boolean): boolean =>
  error === 'sin-conexion' ||
  error === 'inesperado' ||
  (habiaDuda && (error === 'muy-seguido' || error === 'sin-permiso'));

/** Está adentro y duerme al menos esta noche. */
export const puedeCambiarDeHabitacion = (
  { alojado, yaSalio, salida }: Record<'alojado' | 'yaSalio', boolean> & { readonly salida: Fecha },
  hoy: Fecha,
): boolean => alojado && !yaSalio && salida > hoy;

export interface LibresDeUnTipo {
  readonly tipoId: string;
  readonly nombre: string;
  readonly habitaciones: readonly HabitacionParaHoy[];
}

/** Primero las del mismo tipo que la suya; las demás, por nombre. */
export const libresPorTipo = ({
  habitacion,
  libres,
  tipos,
}: Pick<PreparacionDeCambio, 'habitacion' | 'libres' | 'tipos'>): readonly LibresDeUnTipo[] =>
  tipos
    .map((tipo) => ({ ...tipo, habitaciones: libres.filter((h) => h.tipoId === tipo.tipoId) }))
    .filter(({ habitaciones }) => habitaciones.length > 0)
    .toSorted(
      (a, b) =>
        Number(b.tipoId === habitacion.tipoId) - Number(a.tipoId === habitacion.tipoId) ||
        a.nombre.localeCompare(b.nombre, 'es'),
    );

export interface FaltaParaCambiar {
  readonly habitacion?: string;
  readonly motivo?: string;
}

/** Lo que falta, en el orden de la pantalla. */
export function validarCambio(
  elegida: HabitacionParaHoy | null,
  motivo: MotivoDeCambio | null,
): FaltaParaCambiar {
  return {
    ...(elegida === null
      ? { habitacion: 'Elige la habitación.' }
      : elegida.lista
        ? {}
        : {
            habitacion: `La ${elegida.numero} aún no está lista. Espera a que la limpien o elige otra.`,
          }),
    ...(motivo === null ? { motivo: 'Elige por qué cambia.' } : {}),
  };
}
