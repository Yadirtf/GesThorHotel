import { type Fecha, fechaEn } from '@gesthor/dominio';
import { saleDesde } from '../../../compartido/dominio/salida-del-huesped';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { admiteConsumos, type Totales, totalesDe } from '../dominio/folio';
import { siSeVaHoy } from '../dominio/salida-anticipada';
import { cuentasEnUso, type Subcuenta, subcuentasDe } from '../dominio/subcuentas';
import type { CuentaConMovimientos } from './puertos/folios';

export interface VistaFolio extends CuentaConMovimientos {
  readonly totales: Totales;
  /** Las cinco posibles, en orden. */
  readonly subcuentas: readonly Subcuenta[];
  /** Hasta cuál se muestra: 1 si no se ha dividido. */
  readonly cuentasEnUso: number;
  /** Si hoy se le pueden agregar consumos. */
  readonly admiteConsumos: boolean;
  /** El primer día en que puede hacer el check-out. */
  readonly saleDesde: Fecha;
  /** Hasta qué día se le cobraría si se fuera hoy; null: no se le quitaría ninguna noche. */
  readonly siSeVaHoy: Fecha | null;
}

export const hoyEnHotel = (instante: Date): Fecha => fechaEn(instante, ZONA_HOTEL);

export function vistaDe(leida: CuentaConMovimientos, hoy: Fecha): VistaFolio {
  const { cuenta, movimientos, repartos, traslados } = leida;
  const subcuentas = subcuentasDe(cuenta, movimientos, repartos, traslados);
  return {
    ...leida,
    subcuentas,
    cuentasEnUso: cuentasEnUso(subcuentas, movimientos, repartos),
    totales: totalesDe(cuenta, movimientos, traslados),
    admiteConsumos: admiteConsumos(cuenta, hoy),
    saleDesde: saleDesde(cuenta.salida, cuenta.primeraNoche),
    siSeVaHoy: siSeVaHoy(cuenta, hoy),
  };
}
