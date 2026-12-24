import { type Dinero, type Fecha, sumarDias } from '@gesthor/dominio';

import { hoyEnElHotel } from './estadia';
import type { GrupoDeReserva } from './quien-es';
import type { Estadia, Rechazo, Reserva } from './reserva';

/** Los mismos topes que aplica la API. */
export const MAXIMO_POR_ENVIO = 20;

export interface GrupoCompleto extends GrupoDeReserva {
  /** Por número, también las canceladas. */
  readonly reservas: readonly Reserva[];
  /** El hospedaje de las que siguen en pie. */
  readonly total: Dinero;
}

export interface GrupoEnLista extends GrupoDeReserva, Estadia {
  /** Las que siguen en pie. */
  readonly habitaciones: number;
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
export interface PedidoGrupo extends PedidoAlGrupo {
  readonly grupoId: string;
  readonly responsableId: string | null;
}

export type RechazoGrupo =
  Exclude<Rechazo, 'incierta' | 'habitacion-ocupada'> | 'tope' | 'grupo-no-encontrado';

/** Con `muy-seguido` este intento no vendió nada; con los otros dos no se sabe. */
export type ErrorGrupo =
  | { readonly tipo: 'sin-conexion' | 'inesperado' | 'muy-seguido' }
  | { readonly tipo: 'rechazada'; readonly rechazo: RechazoGrupo };

export const enPie = (reservas: readonly Reserva[]): readonly Reserva[] =>
  reservas.filter(({ cancelacion }) => cancelacion === null);

/** De la primera entrada a la última salida; null si no queda ninguna en pie. */
export function estadiaDelGrupo({ reservas }: Pick<GrupoCompleto, 'reservas'>): Estadia | null {
  const [primera, ...otras] = enPie(reservas);
  if (!primera) return null;
  return otras.reduce<Estadia>(
    ({ entrada, salida }, r) => ({
      entrada: r.entrada < entrada ? r.entrada : entrada,
      salida: r.salida > salida ? r.salida : salida,
    }),
    { entrada: primera.entrada, salida: primera.salida },
  );
}

/** Con qué fechas se le agregan más: las suyas, sin los días que ya pasaron. */
export function fechasParaAgregar(
  grupo: Pick<GrupoCompleto, 'reservas'>,
  hoy: Fecha = hoyEnElHotel(),
): Estadia {
  const suya = estadiaDelGrupo(grupo);
  const entrada = suya && suya.entrada > hoy ? suya.entrada : hoy;
  return { entrada, salida: suya && suya.salida > entrada ? suya.salida : sumarDias(entrada, 1) };
}
