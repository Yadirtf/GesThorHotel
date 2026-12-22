import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';

/**
 * El turno que comparten las ventas y las políticas de una sede: una reserva toma la política de antes o la nueva, y
 * dos no guardan a la vez la primera versión.
 */
export const turnoDeReservas = (ejecutor: EjecutorEmpresa): EscriturasPorSede =>
  new EscriturasPorSede(ejecutor, 'reservas');
