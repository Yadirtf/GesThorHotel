import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';

/** Uno por conexión a la base: dos semáforos de la misma sede ocuparían dos conexiones, una solo esperando. */
const TURNOS = new WeakMap<EjecutorEmpresa, EscriturasPorSede>();

/** El turno que comparten los cambios del inventario (#65) y las cargas desde Excel (#78): la base los ordena. */
export function turnoDeInventario(ejecutor: EjecutorEmpresa): EscriturasPorSede {
  const turno = TURNOS.get(ejecutor) ?? new EscriturasPorSede(ejecutor, 'habitaciones');
  TURNOS.set(ejecutor, turno);
  return turno;
}
