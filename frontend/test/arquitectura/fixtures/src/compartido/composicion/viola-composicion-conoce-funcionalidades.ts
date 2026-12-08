// Viola: el contrato de composición no puede conocer una funcionalidad concreta.
import type { Reserva } from '../../funcionalidades/reservas';

export type ReservaComposicion = Reserva;
