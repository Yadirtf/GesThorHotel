import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';

/** Uno por conexión a la base, como el de reservas: dos semáforos de la misma sede ocuparían dos conexiones. */
const TURNOS = new WeakMap<EjecutorEmpresa, EscriturasPorSede>();

/** El turno que comparten las cuentas y las cajas de una sede: nadie cobra mientras se cierra una caja. */
export function turnoDeFolios(ejecutor: EjecutorEmpresa): EscriturasPorSede {
  const turno = TURNOS.get(ejecutor) ?? new EscriturasPorSede(ejecutor, 'folios');
  TURNOS.set(ejecutor, turno);
  return turno;
}
