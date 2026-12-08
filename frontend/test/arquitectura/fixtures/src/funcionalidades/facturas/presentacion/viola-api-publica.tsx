// boundaries/dependencies: entra a un archivo interno de otra funcionalidad, no a su index.ts.
import type { Reserva } from '../../reservas/dominio/reserva';

export const primera = (reservas: readonly Reserva[]) => reservas[0];
