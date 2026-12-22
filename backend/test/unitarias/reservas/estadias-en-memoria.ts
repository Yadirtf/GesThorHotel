import type {
  Estadia,
  RepositorioEstadias,
} from '../../../src/modulos/reservas/aplicacion/puertos/estadias';
import type { TipoConHabitaciones } from '../../../src/modulos/reservas/dominio/disponibilidad';
import type { Noches } from '../../../src/modulos/reservas/dominio/noches';

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Las noches ocupadas de una sede en memoria. */
export function estadiasEnMemoria(tipos: readonly TipoConHabitaciones[]) {
  const estadias: Estadia[] = [];
  const ocupadas = ({ entrada, salida }: Noches): ReadonlySet<string> =>
    new Set(
      estadias.filter((e) => e.salida > entrada && e.entrada < salida).map((e) => e.habitacionId),
    );
  const repositorio: RepositorioEstadias = {
    leer: (_, noches) => Promise.resolve({ tipos, ocupadas: ocupadas(noches) }),
    cambiar: (_, trabajo) =>
      trabajo({
        retenerActivas: (tipoId) =>
          Promise.resolve(tipos.find((t) => t.tipoId === tipoId)?.habitaciones ?? []),
        ocupadas: (noches) => Promise.resolve(ocupadas(noches)),
        crear: (estadia) => {
          estadias.push(estadia);
          return Promise.resolve();
        },
      }),
  };
  return { repositorio, estadias };
}
