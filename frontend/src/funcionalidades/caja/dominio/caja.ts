import type { Dinero, Resultado } from '@gesthor/dominio';

import type { Medio } from '@/compartido/dominio/medios-pago';

export interface CajaAbierta {
  readonly id: string;
  /** El efectivo con que empezó. */
  readonly base: Dinero;
  readonly abiertaEn: Date;
}
export interface MiCaja {
  readonly abierta: CajaAbierta | null;
  /** Las de otras personas en esta sede. Sin nombre: ya no está en el equipo. */
  readonly otrasAbiertas: readonly { readonly nombre: string | null; readonly abiertaEn: Date }[];
}

/** Por qué no cuadra. */
export const MOTIVOS = [
  'cambio-mal-dado',
  'gasto-o-retiro',
  'por-confirmar',
  'medio-equivocado',
  'otro-turno',
  'sin-explicacion',
] as const;
export type Motivo = (typeof MOTIVOS)[number];

/** Contado menos esperado: en contra, faltó. */
export interface Diferencia {
  readonly medio: Medio;
  readonly valor: Dinero;
}
export interface DiferenciaExplicada extends Diferencia {
  readonly motivo: Motivo;
}

export interface RenglonArqueo {
  readonly medio: Medio;
  readonly esperado: Dinero;
  readonly contado: Dinero;
  readonly diferencia: Dinero;
  readonly motivo: Motivo | null;
  /** Lo que se anuló después de cerrar: en contra si fue un pago. */
  readonly anuladoDespues: Dinero;
}
export interface Cierre {
  readonly cerradaEn: Date;
  /** null: su dueño. */
  readonly cerradaPor: { readonly nombre: string | null } | null;
  readonly arqueo: readonly RenglonArqueo[];
}
export interface TurnoCaja {
  readonly id: string;
  readonly persona: { readonly miembroId: string; readonly nombre: string } | null;
  readonly propia: boolean;
  readonly base: Dinero;
  readonly abiertaEn: Date;
  /** null: sigue abierta. */
  readonly cierre: Cierre | null;
}
export type TurnoCerrado = TurnoCaja & { readonly cierre: Cierre };
export const estaCerrada = (turno: TurnoCaja): turno is TurnoCerrado => turno.cierre !== null;

export interface PaginaTurnos {
  readonly turnos: readonly TurnoCaja[];
  readonly siguiente: string | null;
}

export type Conteo = Readonly<Record<Medio, Dinero>>;
export interface PedidoDeCierre {
  readonly turnoId: string;
  readonly contado: Conteo;
  /** Las que se vieron, con su porqué. Vacío en el primer conteo. */
  readonly diferencias: readonly DiferenciaExplicada[];
}
/** Cerró, o no cuadró y sigue abierta. */
export type RespuestaDeCierre =
  | { readonly cerrada: true; readonly turno: TurnoCaja }
  | { readonly cerrada: false; readonly diferencias: readonly Diferencia[] };

/** «sin-conexion» e «inesperado»: no se sabe si quedó. */
export type ErrorCaja =
  | 'sin-conexion'
  | 'inesperado'
  | 'sin-permiso'
  | 'muy-seguido'
  | 'ya-abierta'
  | 'id-en-uso'
  | 'ya-cerrada'
  | 'no-encontrada'
  | 'datos';
export type Respuesta<T> = Promise<Resultado<T, ErrorCaja>>;

const HORA_MS = 3_600_000;
/** Más larga que cualquier turno: alguien se fue sin cerrarla. */
const HORAS_OLVIDADA = 16;
export const pareceOlvidada = (abiertaEn: Date, ahora: number): boolean =>
  ahora - abiertaEn.getTime() >= HORAS_OLVIDADA * HORA_MS;
