import { Dinero, type Fecha } from '@gesthor/dominio';
import type { Cuenta } from './folio';
import type { Subcuenta } from './subcuentas';

/**
 * Desde el día de entrada, el huésped pudo alojarse y su reserva cancelarse después: devolver ese pago cuadraría la caja sin que nadie
 * lo note. Y si otra cuenta debe, sacaría más de lo que la reserva entera tiene a favor. Eso lo decide quien también puede
 * anular pagos (ADR-0029).
 */
export const devolverPideAutorizacion = (
  { entrada }: Pick<Cuenta, 'entrada'>,
  subcuentas: readonly Subcuenta[],
  hoy: Fecha,
): boolean => hoy >= entrada || subcuentas.some(({ saldo }) => saldo.esMayorQue(Dinero.cero()));
