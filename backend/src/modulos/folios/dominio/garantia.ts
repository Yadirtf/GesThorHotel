import type { Fecha } from '@gesthor/dominio';

/** Una reserva en pie, como la dice el módulo de reservas. */
export interface PorLlegar {
  readonly reservaId: string;
  readonly numero: number;
  readonly entrada: Fecha;
  readonly grupoId: string | null;
  readonly companiaId: string | null;
  /** false: ya entró, y está solo porque lo que pagó cubre a su grupo. */
  readonly porLlegar: boolean;
}

/**
 * Las que están por llegar y nadie ha asegurado (#94): ni un pago en su cuenta o en otra de su grupo, ni una empresa a la
 * que el hotel le fía. Se deduce cada vez: anular el único pago la devuelve a la lista. Primero la que llega antes.
 */
export function sinGarantia(
  reservas: readonly PorLlegar[],
  conPago: ReadonlySet<string>,
  conCredito: ReadonlySet<string>,
): readonly PorLlegar[] {
  const gruposConPago = new Set(
    reservas.flatMap(({ reservaId, grupoId }) => (conPago.has(reservaId) && grupoId) || []),
  );
  return reservas
    .filter(
      ({ reservaId, grupoId, companiaId, porLlegar }) =>
        porLlegar &&
        !conPago.has(reservaId) &&
        !(grupoId && gruposConPago.has(grupoId)) &&
        !(companiaId && conCredito.has(companiaId)),
    )
    .toSorted((a, b) => a.entrada.localeCompare(b.entrada) || a.numero - b.numero);
}
