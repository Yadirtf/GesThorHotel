import { Dinero, type Fecha } from '@gesthor/dominio';

import { partesDe, type Subcuenta } from './cuentas';
import type { Folio } from './folio';
import type { PedidoDeSalida } from './salida';

/** El huésped se va antes de lo reservado (#102): paga las noches que durmió y las demás se quitan. */
export interface PedidoDeSalirAntes extends PedidoDeSalida {
  readonly salida: Fecha;
  /** Lo que se le dijo que cuesta el hospedaje: si ya no es eso, no se quita nada. */
  readonly totalVisto: Dinero;
  readonly versionVista: number;
  /** Cuántas se quitan. No se manda: es para decirlo. */
  readonly quita: number;
}

export interface LoQueSeQuita {
  readonly salida: Fecha;
  readonly quita: number;
  readonly quedan: number;
  /** El hospedaje como quedaría. */
  readonly total: Dinero;
  /** Lo que le faltaría por pagar a toda la reserva. Negativo: a su favor. */
  readonly saldo: Dinero;
  /** Lo mismo, por cada cuenta en que está dividida. */
  readonly cuentas: readonly Subcuenta[];
}

type Cobrado = Pick<
  Folio,
  'noches' | 'alojamiento' | 'saldo' | 'siSeVaHoy' | 'repartoHospedaje'
> & { readonly cuentas: readonly Subcuenta[] };

/** Cómo quedaría si se fuera hoy; null: no se le quitaría ninguna noche. */
export function siSeFueraHoy({
  noches,
  alojamiento,
  saldo,
  siSeVaHoy: salida,
  cuentas,
  repartoHospedaje,
}: Cobrado): LoQueSeQuita | null {
  if (salida === null) return null;
  const duerme = noches.filter(({ fecha }) => fecha < salida);
  const total = duerme.reduce((suma, { precio }) => suma.sumar(precio), Dinero.cero());
  const [antes, luego] = [alojamiento, total].map((monto) => partesDe(monto, repartoHospedaje));
  const cambia = (i: number) => (antes?.[i] ?? Dinero.cero()).restar(luego?.[i] ?? Dinero.cero());
  return {
    ...{ salida, total, quedan: duerme.length, quita: noches.length - duerme.length },
    saldo: saldo.restar(alojamiento.restar(total)),
    cuentas: cuentas.map(({ numero, saldo: suyo }) => ({
      numero,
      saldo: suyo.restar(cambia(numero - 1)),
    })),
  };
}

export const seQuitaronEn = ({ noches }: Folio, { salida }: PedidoDeSalirAntes): boolean =>
  noches.length > 0 && noches.every(({ fecha }) => fecha < salida);

/** Llegó hoy por una noche: la paga, y si se va hoy el check-out se hace hoy. */
export const saleElMismoDia = (
  { siSeVaHoy, saleDesde }: Pick<Folio, 'siSeVaHoy' | 'saleDesde'>,
  salida: Fecha,
  hoy: Fecha,
): boolean => siSeVaHoy === null && saleDesde <= hoy && hoy < salida;
