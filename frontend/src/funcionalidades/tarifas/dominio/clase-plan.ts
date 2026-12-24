import type { Plan } from './planes';

/** A quién se le ofrece un plan. No se cambia después de crearlo (#92). */
export type ClasePlan = 'todos' | 'convenio';

/** Los mismos topes que aplica la API: cada clase tiene el suyo. */
export const MAXIMO_POR_CLASE: Readonly<Record<ClasePlan, number>> = { todos: 10, convenio: 20 };

export const claseDe = ({ convenio }: Pick<Plan, 'convenio'>): ClasePlan =>
  convenio ? 'convenio' : 'todos';

export const planesDe = (planes: readonly Plan[], clase: ClasePlan): readonly Plan[] =>
  planes.filter((plan) => claseDe(plan) === clase);

export const textoLlena = (clase: ClasePlan): string =>
  `Ya tienes ${MAXIMO_POR_CLASE[clase]} de estos, el máximo. Archiva uno para crear otro.`;

export const estaLlena = (planes: readonly Plan[], clase: ClasePlan): boolean =>
  planesDe(planes, clase).length >= MAXIMO_POR_CLASE[clase];
