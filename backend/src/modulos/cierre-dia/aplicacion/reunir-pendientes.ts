import type { CajaSinCerrar, Lista, LlegadaSinResolver, Pendientes } from './puertos/cierres';

interface EnHabitacion {
  readonly reservaId: string;
  readonly habitacionId: string;
}

/** Lo que dicen las reservas, las cuentas y el inventario, leído en el mismo instante. */
interface Leido {
  readonly llegadas: Lista<EnHabitacion & Pick<LlegadaSinResolver, 'noLlego'>>;
  readonly salidas: Lista<EnHabitacion>;
  readonly cajas: Lista<CajaSinCerrar>;
  readonly conSenales: ReadonlySet<string>;
  /** El número de cada habitación, por su id. */
  readonly numeros: ReadonlyMap<string, string>;
}

export function reunirPendientes({
  llegadas,
  salidas,
  cajas,
  conSenales,
  numeros,
}: Leido): Pendientes {
  const habitacion = (id: string) => numeros.get(id) ?? '';
  return {
    llegadas: {
      cuantas: llegadas.cuantas,
      primeras: llegadas.primeras.map(({ reservaId, habitacionId, noLlego }) => ({
        ...{ reservaId, habitacion: habitacion(habitacionId), noLlego },
        conSenales: conSenales.has(reservaId),
      })),
    },
    salidas: {
      cuantas: salidas.cuantas,
      primeras: salidas.primeras.map(({ reservaId, habitacionId }) => ({
        ...{ reservaId, habitacion: habitacion(habitacionId) },
      })),
    },
    cajas,
  };
}
