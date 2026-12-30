import { Dinero, repartirPorcentajes } from '@gesthor/dominio';
import { type Cuenta, sumar, totalesDe } from './folio';
import type { MovimientoNuevo } from './movimiento';
import { MAX_CUENTAS, repartoDe, type Repartos } from './reparto';
import { type TrasladoNuevo, trasladadoDe } from './traslado';

/** Lo que le toca a cada cuenta de una reserva. La suma de los saldos es el saldo de la reserva (ADR-0028). */
export interface Subcuenta {
  /** De 1 a 5. */
  readonly numero: number;
  /** Lo que le toca pagar del hospedaje, o de la penalidad, y de los consumos. */
  readonly cargos: Dinero;
  readonly pagos: Dinero;
  /** Lo que de ella debe una empresa (#101). */
  readonly trasladado: Dinero;
  /** Lo que le falta. Negativo: a su favor. */
  readonly saldo: Dinero;
}

const NUMEROS = Array.from({ length: MAX_CUENTAS }, (_, i) => i + 1);

export function subcuentasDe(
  cuenta: Cuenta,
  movimientos: readonly MovimientoNuevo[],
  repartos: Repartos,
  traslados: readonly TrasladoNuevo[],
): readonly Subcuenta[] {
  const { alojamiento, penalidad } = totalesDe(cuenta, movimientos, traslados);
  const hospedaje = repartirPorcentajes(alojamiento.sumar(penalidad), repartoDe(repartos, null));
  // Una anulación se reparte como su original: así se borran peso a peso.
  const consumos = movimientos
    .filter((m) => m.tipo === 'consumo')
    .map((m) => repartirPorcentajes(m.monto, repartoDe(repartos, m.anulacion?.anulaId ?? m.id)));
  return NUMEROS.map((numero, i) => {
    const cargos = sumar([hospedaje, ...consumos].map((partes) => partes[i] ?? Dinero.cero()));
    const pagos = sumar(
      movimientos.filter((m) => m.tipo === 'pago' && m.cuenta === numero).map((m) => m.monto),
    );
    const trasladado = trasladadoDe(traslados, numero);
    const saldo = cargos.restar(pagos).restar(trasladado);
    return { numero, cargos, pagos, trasladado, saldo };
  });
}

/** Hasta la última que paga algo o tiene dinero: la 1 siempre está. Lo anulado no cuenta. */
export function cuentasEnUso(
  subcuentas: readonly Subcuenta[],
  movimientos: readonly MovimientoNuevo[],
  repartos: Repartos,
): number {
  const anulados = new Set(movimientos.map((m) => m.anulacion?.anulaId));
  const cargos = [
    null,
    ...movimientos
      .filter((m) => m.tipo === 'consumo' && !m.anulacion && !anulados.has(m.id))
      .map((m) => m.id),
  ].map((cargo) => repartoDe(repartos, cargo));
  const enUso = subcuentas.filter(
    ({ pagos, trasladado }, i) =>
      !pagos.esCero() || !trasladado.esCero() || cargos.some((partes) => (partes[i] ?? 0) > 0),
  );
  return Math.max(1, ...enUso.map((s) => s.numero));
}

/** Las que deben menos que cero y quedaron peor que antes. */
export const quedaAFavor = (antes: readonly Subcuenta[], despues: readonly Subcuenta[]): boolean =>
  despues.some(({ saldo }, i) => saldo.esNegativo() && (antes[i]?.saldo.esMayorQue(saldo) ?? true));
