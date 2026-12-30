import { Dinero } from '@gesthor/dominio';
import type { Cuenta } from './folio';
import type { Subcuenta } from './subcuentas';

const CERO = Dinero.cero();
const SIN_PEDIR: Readonly<Record<Integracion, Factura['estado']>> = {
  pendiente: 'pendiente_integracion',
};

/** Si hay con quién emitir facturas. Hoy, no: CONTA no ha publicado su API (ADR-0041). */
export type Integracion = 'pendiente';

/** Cada cuenta con cargos lleva la suya. */
export interface Factura {
  /** «pendiente_integracion»: el hotel la hace en su sistema de siempre. No se emitirá sola después. */
  readonly estado: 'pendiente_integracion';
}

/** null: no hay nada que facturar todavía. Se deduce siempre: guardarla dejaría facturas dobles para el día en que se active. */
export function facturaDe(
  { cierre, cancelacion }: Pick<Cuenta, 'cierre' | 'cancelacion'>,
  { cargos, saldo }: Pick<Subcuenta, 'cargos' | 'saldo'>,
  integracion: Integracion,
): Factura | null {
  const cobrada = cancelacion !== null && !saldo.esMayorQue(CERO);
  if (!cargos.esMayorQue(CERO) || !(cierre || cobrada)) return null;
  return { estado: SIN_PEDIR[integracion] };
}
