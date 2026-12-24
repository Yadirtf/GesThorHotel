import type { Dinero, Fecha, Resultado } from '@gesthor/dominio';

/** Lo pidió el huésped; fue un error del hotel o no puede recibirlo (nunca cuesta); o no llegó. */
export type Motivo = 'huesped' | 'hotel' | 'no-show';

export interface Cancelacion {
  readonly motivo: Motivo;
  /** Lo que corresponde cobrar; no dice si ya se cobró. */
  readonly penalidad: Dinero;
}

export interface PedidoDeCancelar {
  readonly reservaId: string;
  readonly motivo: Motivo;
  /** Lo que se le dijo al huésped: si ya no es eso, no se cancela. */
  readonly penalidadVista: Dinero;
}

export interface CostoDeCancelar {
  /** El último minuto gratis, en la hora del hotel; null: no hay un límite. */
  readonly gratisHasta: { readonly fecha: Fecha; readonly hora: string } | null;
  /** Cuesta desde que se reservó. Si no, y no hay límite, cancelar nunca cuesta. */
  readonly nuncaGratis: boolean;
  /** Solo lo que hoy se puede hacer. */
  readonly opciones: readonly Cancelacion[];
}

/** «Cancelar reserva» y «No llegó» son dos botones: cada uno abre su propia pregunta. */
export type Accion = 'cancelar' | 'no-llego';

export function accionesDe(cancelable: readonly Motivo[]): readonly Accion[] {
  // Pasada la entrada, lo normal es que no haya llegado: va primero.
  return [
    ...(cancelable.includes('no-show') ? (['no-llego'] as const) : []),
    ...(cancelable.some((motivo) => motivo !== 'no-show') ? (['cancelar'] as const) : []),
  ];
}

/** Lo que se hará si confirma. Si hoy ya no la puede cancelar el huésped, solo queda el error del hotel. */
export function opcionDe(
  { opciones }: CostoDeCancelar,
  accion: Accion,
  porElHotel: boolean,
): Cancelacion | null {
  const de = (motivo: Motivo) => opciones.find((opcion) => opcion.motivo === motivo) ?? null;
  if (accion === 'no-llego') return de('no-show');
  return porElHotel ? de('hotel') : (de('huesped') ?? de('hotel'));
}

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no cambió nada. */
export type ErrorCancelar =
  | 'sin-conexion'
  | 'inesperado'
  | 'ya-no-activa'
  | 'cobro-cambio'
  | 'fuera-de-plazo'
  | 'ya-llego'
  | 'no-encontrada'
  | 'pide-contrasena'
  | 'sin-permiso'
  | 'muy-seguido';

export const esIncierto = (error: ErrorCancelar): boolean =>
  error === 'sin-conexion' || error === 'inesperado';

const SIN_SALIDA: ReadonlySet<ErrorCancelar> = new Set([
  'ya-no-activa',
  'fuera-de-plazo',
  'ya-llego',
  'no-encontrada',
  'pide-contrasena',
  'sin-permiso',
]);
/** Volver a intentarlo no cambia la respuesta. */
export const sinSalida = (error: ErrorCancelar): boolean => SIN_SALIDA.has(error);

export type RespuestaCancelar<T> = Promise<Resultado<T, ErrorCancelar>>;
