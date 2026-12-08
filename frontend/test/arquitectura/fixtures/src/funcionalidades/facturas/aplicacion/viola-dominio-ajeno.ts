// boundaries/dependencies: un caso de uso usa el dominio de otra funcionalidad.
import type { Reserva } from '../../reservas/dominio/reserva';

export const idDe = (reserva: Reserva): string => reserva.id;
