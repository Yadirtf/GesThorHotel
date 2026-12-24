import { fallo, exito, type Resultado } from '@gesthor/dominio';
import { cuantasLibres, primeraLibre, type TipoConHabitaciones } from './disponibilidad';
import { type ErrorReserva, errorSinCupo } from './errores-reserva';
import { cuantasPorTipo, type HabitacionPedida } from './grupo';

/** Lo que hay al vender, ya retenido. */
export interface Existencias {
  /** Por tipo, en orden de número. */
  readonly activas: ReadonlyMap<string, readonly string[]>;
  readonly ocupadas: ReadonlySet<string>;
  readonly alFinal: ReadonlySet<string>;
}

/** Una habitación distinta para cada reserva pedida, por su id; o por qué no alcanzan. */
export function repartirHabitaciones(
  pedidas: readonly Omit<HabitacionPedida, 'personas'>[],
  { activas, ocupadas, alFinal }: Existencias,
  tipos: readonly TipoConHabitaciones[],
  desenlace: 'reservó' | 'apartó' = 'reservó',
): Resultado<ReadonlyMap<string, string>, ErrorReserva> {
  for (const [tipoId, cuantas] of cuantasPorTipo(pedidas)) {
    const quedan = cuantasLibres(activas.get(tipoId) ?? [], ocupadas);
    if (quedan < cuantas) {
      const nombre = tipos.find((t) => t.tipoId === tipoId)?.nombre ?? '';
      return fallo(errorSinCupo(nombre, quedan, cuantas, desenlace));
    }
  }
  const tomadas = new Set(ocupadas);
  const lugares = new Map<string, string>();
  for (const { reservaId, tipoId } of pedidas) {
    const habitacionId = primeraLibre(activas.get(tipoId) ?? [], tomadas, alFinal);
    if (habitacionId === null) throw new Error('Se contaron más habitaciones de las que hay');
    tomadas.add(habitacionId);
    lugares.set(reservaId, habitacionId);
  }
  return exito(lugares);
}
