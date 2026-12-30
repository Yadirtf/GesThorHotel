import { type Dinero, type Fecha, sumarDias } from '@gesthor/dominio';

import type { Apartadas } from './apartadas';
import { hoyEnElHotel } from './estadia';
import type { GrupoDeReserva } from './quien-es';
import type { Estadia, Rechazo, Reserva } from './reserva';
import type { Responsable } from './responsable-grupo';

/** Los mismos topes que aplica la API. */
export const MAXIMO_POR_ENVIO = 20;

export interface GrupoCompleto extends GrupoDeReserva {
  /** La que responde (#246). null: es una persona, o nadie. */
  readonly empresa: {
    readonly companiaId: string;
    /** null al dar soporte. */
    readonly nit: string | null;
    /** Ya no se le puede vender ni apartar más. */
    readonly archivada: boolean;
  } | null;
  /** Por número, también las canceladas. */
  readonly reservas: readonly Reserva[];
  /** El hospedaje de las que siguen en pie. */
  readonly total: Dinero;
  /** Lo que se le guarda sin vender, mientras no venza. */
  readonly apartadas: readonly Apartadas[];
}

export interface GrupoEnLista extends GrupoDeReserva, Estadia {
  /** Las que siguen en pie. */
  readonly habitaciones: number;
  /** Las que se le guardan sin vender. */
  readonly apartadas: number;
}
export interface Grupos {
  readonly grupos: readonly GrupoEnLista[];
  readonly hayMas: boolean;
}

/** Todas o ninguna. Repetir el mismo pedido no vende dos veces. */
export interface PedidoAlGrupo extends Estadia {
  readonly planId: string | null;
  readonly totalVisto: Dinero;
  readonly habitaciones: readonly {
    readonly reservaId: string;
    readonly tipoId: string;
    readonly personas: number;
  }[];
}
/** Más habitaciones para un grupo que ya existe. */
export interface PedidoAgregar extends PedidoAlGrupo {
  /** De las que tiene apartadas; sin este campo, de las libres. */
  readonly bloqueoId?: string;
}
export interface PedidoGrupo extends PedidoAlGrupo, Responsable {
  readonly grupoId: string;
}

export type RechazoGrupo =
  | Exclude<Rechazo, 'incierta' | 'habitacion-ocupada'>
  | 'compania-archivada'
  | 'tope'
  | 'grupo-no-encontrado'
  | 'apartadas-no-encontradas'
  | 'ya-liberadas';

/** Con `muy-seguido` este intento no vendió nada; con los otros dos no se sabe. */
export type ErrorGrupo =
  | { readonly tipo: 'sin-conexion' | 'inesperado' | 'muy-seguido' }
  | { readonly tipo: 'rechazada'; readonly rechazo: RechazoGrupo };

export const enPie = (reservas: readonly Reserva[]): readonly Reserva[] =>
  reservas.filter(({ cancelacion }) => cancelacion === null);

type LoSuyo = Pick<GrupoCompleto, 'reservas' | 'apartadas'>;

/** De la primera entrada a la última salida, con lo apartado; null si no le queda nada. */
export function estadiaDelGrupo({ reservas, apartadas }: LoSuyo): Estadia | null {
  const [primera, ...otras] = [...enPie(reservas), ...apartadas];
  if (!primera) return null;
  return otras.reduce<Estadia>(
    ({ entrada, salida }, r) => ({
      entrada: r.entrada < entrada ? r.entrada : entrada,
      salida: r.salida > salida ? r.salida : salida,
    }),
    { entrada: primera.entrada, salida: primera.salida },
  );
}

/** Con qué fechas se le agregan más: las de su próxima llegada, sin los días que ya pasaron. */
export function fechasParaAgregar(grupo: LoSuyo, hoy: Fecha = hoyEnElHotel()): Estadia {
  const [suya] = [...enPie(grupo.reservas), ...grupo.apartadas]
    .filter(({ salida }) => salida > hoy)
    .toSorted((a, b) => a.entrada.localeCompare(b.entrada));
  const entrada = suya && suya.entrada > hoy ? suya.entrada : hoy;
  return { entrada, salida: suya?.salida ?? sumarDias(entrada, 1) };
}
