import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';

export const TURNO_RESERVAS = 'reservas';

/** Uno por conexión a la base: dos semáforos de la misma sede ocuparían dos conexiones, una solo esperando. */
const TURNOS = new WeakMap<EjecutorEmpresa, EscriturasPorSede>();

/**
 * El turno que comparten las ventas, los cambios y las políticas de una sede: una reserva toma la política de antes o
 * la nueva, y dos no guardan a la vez la primera versión.
 */
export function turnoDeReservas(ejecutor: EjecutorEmpresa): EscriturasPorSede {
  const turno = TURNOS.get(ejecutor) ?? new EscriturasPorSede(ejecutor, TURNO_RESERVAS);
  TURNOS.set(ejecutor, turno);
  return turno;
}
