import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';

/** El turno que comparten los cambios del inventario (#65) y las cargas desde Excel (#78): la base los ordena. */
export const turnoDeInventario = (ejecutor: EjecutorEmpresa): EscriturasPorSede =>
  new EscriturasPorSede(ejecutor, 'habitaciones');
