import type { Dinero, Fecha, Resultado } from '@gesthor/dominio';

import type { Cancelacion, Motivo } from './cancelacion';
import type { PlanDeReserva, PlanOfrecido } from './planes';
import type { GrupoDeReserva } from './quien-es';

/** De qué día a qué día. La noche de la salida no se ocupa. */
export interface Estadia {
  readonly entrada: Fecha;
  readonly salida: Fecha;
}

/** Noches seguidas que valen lo mismo. */
export interface Tramo {
  readonly desde: Fecha;
  readonly noches: number;
  readonly precio: Dinero;
}

export interface TipoCotizado {
  readonly tipoId: string;
  readonly nombre: string;
  readonly capacidad: number;
  readonly libres: number;
  /** Por qué no se le puede ofrecer a esas personas, aunque esté libre. */
  readonly problema: 'no-caben' | 'sin-precio' | null;
  readonly total: Dinero | null;
  readonly tramos: readonly Tramo[];
  /** El total con cada plan; vacío si no se le puede ofrecer. */
  readonly planes: readonly { readonly planId: string; readonly total: Dinero }[];
}

export interface Cotizacion extends Estadia {
  readonly hoy: Fecha;
  /** Las noches que hay que reservar para entrar ese día, si se pidieron menos (#79): así no se vende nada. */
  readonly estanciaMinima: number | null;
  readonly tipos: readonly TipoCotizado[];
  readonly planes: readonly PlanOfrecido[];
  /** Solo si no se puede vender nada: las mismas noches, lo más cerca posible. */
  readonly otrasFechas: readonly Estadia[];
}

export interface Reserva extends Estadia {
  readonly reservaId: string;
  /** El que se dicta por teléfono. */
  readonly numero: number;
  readonly personas: number;
  readonly tipo: string;
  /** null: se reservó sin sus datos. */
  readonly huesped: string | null;
  /** Por cuál empresa o agencia viene (#92); null: por ninguna, o se mira con PIN. */
  readonly compania: string | null;
  /** null: con la tarifa normal. */
  readonly plan: PlanDeReserva | null;
  readonly total: Dinero;
  /** null: sigue en pie. */
  readonly cancelacion: Cancelacion | null;
  /** Con qué motivos se puede cancelar hoy. */
  readonly cancelable: readonly Motivo[];
  /** null: no es de un grupo. */
  readonly grupo: GrupoDeReserva | null;
  /** El check-in (#98); null: no ha llegado, o no se anotó. */
  readonly llegada: { readonly llegadaId: string; readonly registradaEn: string } | null;
  /** El check-out (#102); null: no ha salido, o no se anotó. */
  readonly cierre: { readonly salidaId: string; readonly registradaEn: string } | null;
}

/** Una reserva en el historial de un huésped (#84), en cualquiera de las sedes que lleva quien mira. */
export interface ReservaDeHuesped extends Pick<
  Reserva,
  'reservaId' | 'numero' | 'entrada' | 'salida' | 'tipo' | 'total' | 'cancelacion'
> {
  readonly sedeId: string;
  readonly sede: string;
}
export interface HistorialDeHuesped {
  readonly reservas: readonly ReservaDeHuesped[];
  readonly hayMas: boolean;
}

export interface PaginaReservas {
  readonly reservas: readonly Reserva[];
  readonly siguiente: string | null;
}

export interface Pedido extends Estadia {
  /** Lo genera la app: repetirlo no reserva dos veces. */
  readonly reservaId: string;
  readonly tipoId: string;
  /** null: la primera libre del tipo. */
  readonly habitacionId: string | null;
  readonly personas: number;
  readonly huespedId: string | null;
  readonly planId: string | null;
  readonly companiaId: string | null;
  /** El que se le dijo a quien llama: si ya no es ese, no se reserva. */
  readonly totalVisto: Dinero;
}

/** La API dijo que no y hay algo que decidir. */
export type Rechazo =
  | 'agotada'
  | 'habitacion-ocupada'
  | 'precio-cambio'
  | 'sin-precio'
  | 'estancia-minima'
  | 'plan-no-disponible'
  | 'huesped-no-disponible'
  | 'compania-no-disponible'
  | 'falta-permiso-empresa'
  | 'id-en-uso'
  | 'sede-inactiva'
  | 'sin-permiso'
  | 'datos'
  /** Un intento anterior no tuvo respuesta y este se rechazó sin mirar si aquel quedó. */
  | 'incierta';

export type ErrorReservas =
  | { readonly tipo: 'sin-conexion' | 'inesperado' }
  | { readonly tipo: 'rechazada'; readonly rechazo: Rechazo };

export type Respuesta<T> = Promise<Resultado<T, ErrorReservas>>;

export type ErrorBuscar =
  'no-encontrada' | 'muy-seguido' | 'sin-permiso' | 'sin-conexion' | 'inesperado';
export type RespuestaBuscar = Promise<Resultado<Reserva, ErrorBuscar>>;
