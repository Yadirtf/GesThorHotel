import { Dinero, type Fecha, fechaEn, sumarDias } from '@gesthor/dominio';
import { saleDesde } from '../../../compartido/dominio/salida-del-huesped';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import type { CodigoErrorFolio } from './errores-folio';
import type { Cierre, Cuenta } from './folio';
import type { Subcuenta } from './subcuentas';

/** Por qué se deshace un check-out. De una lista: escrito a mano podría traer datos de una persona. */
export const MOTIVOS_DE_REABRIR = [
  'reserva-equivocada',
  'sigue-alojado',
  'falta-un-consumo',
] as const;
export type MotivoDeReabrir = (typeof MOTIVOS_DE_REABRIR)[number];

/** Cómo quedó la habitación de quien se fue; la pone el módulo de reservas. */
export interface HabitacionQueSeDeja {
  readonly habitacionId: string;
  readonly numero: string;
  /** Cómo estaba si quedó sucia ahora; null: no estaba limpia, o ya la usa otra persona. */
  readonly anterior: string | null;
}

/** Lo que tiene recepción para corregir su propio error; después, solo quien tenga el permiso. */
export const MINUTOS_PARA_REABRIR = 60;

/** Quien supervisa, hasta el final del día siguiente: después la habitación y la caja ya son de otros. */
export function aTiempoDeReabrir(
  { registradaEn }: Cierre,
  {
    ahora,
    hoy,
    supervisa,
  }: { readonly ahora: Date; readonly hoy: Fecha; readonly supervisa: boolean },
): boolean {
  return supervisa
    ? hoy <= sumarDias(fechaEn(registradaEn, ZONA_HOTEL), 1)
    : ahora.getTime() - registradaEn.getTime() <= MINUTOS_PARA_REABRIR * 60_000;
}

/**
 * Qué impide el check-out, o null (#102, ADR-0035). Cada cuenta en cero: lo que a una le sobra no paga lo que otra debe,
 * porque son personas distintas (ADR-0028). Lo que pasó a una empresa ya no lo debe la cuenta. Quien se va el mismo día en
 * que llegó también sale, pero no con PIN.
 */
export function impideSalir(
  { primeraNoche, salida }: Pick<Cuenta, 'primeraNoche' | 'salida'>,
  subcuentas: readonly Subcuenta[],
  hoy: Fecha,
  conPin = false,
): Extract<CodigoErrorFolio, `salida.${string}`> | null {
  if (primeraNoche === null) return 'salida.sin_llegada';
  if (hoy < (conPin ? salida : saleDesde(salida, primeraNoche))) return 'salida.antes_de_tiempo';
  const cero = Dinero.cero();
  if (subcuentas.some(({ saldo }) => saldo.esMayorQue(cero))) return 'salida.saldo_pendiente';
  return subcuentas.some(({ saldo }) => saldo.esNegativo()) ? 'salida.saldo_a_favor' : null;
}
