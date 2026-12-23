import type { Borrador, HabitacionElegida } from '../dominio/borrador';
import type { Estadia } from '../dominio/reserva';
import { empezado, useBorrador } from './use-nueva-reserva';

export interface HuecoElegido extends Estadia {
  readonly habitacion: HabitacionElegida;
  readonly tipo: { readonly tipoId: string; readonly capacidad: number };
}

/**
 * Deja la nueva reserva lista con el hueco que se tocó en el calendario (#85). Si había una a medio llenar puede ser la
 * misma llamada: conserva al huésped, las personas y el plan, y la pantalla lo avisa.
 */
export function useReservarHabitacion(sedeId: string): (hueco: HuecoElegido) => void {
  const [, cambiar] = useBorrador(sedeId);
  return ({ entrada, salida, habitacion, tipo: { tipoId, capacidad } }) => {
    cambiar((previo): Borrador => {
      const personas = empezado(previo) ? previo.personas : Math.min(previo.personas, capacidad);
      return { ...previo, entrada, salida, personas, tipoId, habitacion, rechazo: null };
    });
  };
}
