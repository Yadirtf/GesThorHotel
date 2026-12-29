import { type Fecha, fechaEn, sumarDias } from '@gesthor/dominio';

import { conSaldoAFavor, debe, type Folio } from './folio';

/** El check-out vigente (#102): desde ahí los cargos no cambian. */
export interface Cierre {
  readonly salidaId: string;
  readonly registradaEn: Date;
}

export const MOTIVOS_DE_REABRIR = [
  'reserva-equivocada',
  'sigue-alojado',
  'falta-un-consumo',
] as const;
export type MotivoDeReabrir = (typeof MOTIVOS_DE_REABRIR)[number];

export interface PedidoDeSalida {
  /** El id del check-out, que genera la app: repetirlo no lo hace dos veces. */
  readonly movimientoId: string;
  readonly reservaId: string;
}
export interface PedidoDeReabrir extends PedidoDeSalida {
  readonly motivo: MotivoDeReabrir;
}

export type ErrorDeSalida =
  | 'salida-sin-llegada'
  | 'salida-otro-dia'
  | 'salida-debe'
  | 'salida-a-favor'
  | 'salida-ya-hecha'
  | 'salida-deshecha'
  | 'salida-id-en-uso'
  | 'salida-no-esta'
  | 'salida-plazo'
  | 'salida-habitacion-ocupada'
  | 'salida-nada-por-quitar'
  | 'salida-cambio'
  | 'estadia-cerrada';

export const salioEn = ({ cierre }: Folio, { movimientoId }: PedidoDeSalida): boolean =>
  cierre?.salidaId === movimientoId;
export const reabiertaEn = (folio: Folio, pedido: PedidoDeSalida): boolean =>
  !salioEn(folio, pedido);

/** Lo que falta para el check-out, en el orden en que se resuelve. */
export type FaltaParaSalir = 'llegada' | 'dia' | 'pagar' | 'devolver' | 'nada';

/** null: no se habla de salir, porque ya salió, se canceló o todavía no ha llegado. */
export function queFaltaParaSalir(
  folio: Pick<Folio, 'cuentas' | 'cierre'>,
  {
    cancelacion,
    llegada,
    salida,
  }: {
    readonly cancelacion: object | null;
    readonly llegada: object | null;
    readonly salida: Fecha;
  },
  hoy: Fecha,
): FaltaParaSalir | null {
  if (cancelacion || folio.cierre) return null;
  if (!llegada) return hoy >= salida ? 'llegada' : null;
  if (hoy < salida) return 'dia';
  if (debe(folio)) return 'pagar';
  return conSaldoAFavor(folio).length > 0 ? 'devolver' : 'nada';
}

const HORA_MS = 60 * 60_000;
const ultimoDia = ({ registradaEn }: Cierre): Fecha =>
  sumarDias(fechaEn(registradaEn, 'America/Bogota'), 1);

export type QuienReabre =
  | { readonly puede: true }
  /** `hasta`: el último día en que otro puede; null si ya nadie. */
  | { readonly puede: false; readonly hasta: Fecha | null };

/** Recepción corrige su propio error en la primera hora; quien supervisa, hasta el día siguiente. La API lo vuelve a mirar. */
export function quienReabre(cierre: Cierre, ahora: Date, supervisa: boolean): QuienReabre {
  const hasta = ultimoDia(cierre);
  if (fechaEn(ahora, 'America/Bogota') > hasta) return { puede: false, hasta: null };
  return supervisa || ahora.getTime() - cierre.registradaEn.getTime() < HORA_MS
    ? { puede: true }
    : { puede: false, hasta };
}
