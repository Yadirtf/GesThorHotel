import { type Fecha, fechaEn } from '@gesthor/dominio';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { admiteConsumos, type Totales, totalesDe } from '../dominio/folio';
import type { CuentaConMovimientos } from './puertos/folios';

export interface VistaFolio extends CuentaConMovimientos {
  readonly totales: Totales;
  /** Si hoy se le pueden agregar consumos. */
  readonly admiteConsumos: boolean;
}

export const hoyEnHotel = (instante: Date): Fecha => fechaEn(instante, ZONA_HOTEL);

export const vistaDe = ({ cuenta, movimientos }: CuentaConMovimientos, hoy: Fecha): VistaFolio => ({
  cuenta,
  movimientos,
  totales: totalesDe(cuenta, movimientos),
  admiteConsumos: admiteConsumos(cuenta, hoy),
});
