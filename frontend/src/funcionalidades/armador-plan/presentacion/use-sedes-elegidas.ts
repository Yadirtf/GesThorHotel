import { useQueryClient } from '@tanstack/react-query';

import type { PlanEscrito } from '../dominio/plan-escrito';

const LLAVE = ['armador-plan', 'sedes-elegidas'];
interface Elegidas {
  /** El plan como quedó en la dirección. */
  readonly plan: string | undefined;
  readonly sedes: readonly (string | null)[];
}

/**
 * De qué sede es cada fila no va en la dirección, que se puede compartir. Se recuerda unos minutos en esta pestaña para
 * no preguntarlo otra vez al ir a elegir la sede de trabajo y volver (#82).
 */
export function useSedesElegidas() {
  const memoria = useQueryClient();
  return {
    /** Devuelve el mismo plan. */
    guardar: (plan: string | undefined, escrito: PlanEscrito) => {
      const elegidas: Elegidas = { plan, sedes: escrito.map((s) => s.sedeId) };
      memoria.setQueryData(LLAVE, elegidas);
      return plan;
    },
    /** Solo si es el mismo plan que se guardó. */
    poner: (plan: string, escrito: PlanEscrito): PlanEscrito => {
      const elegidas = memoria.getQueryData<Elegidas>(LLAVE);
      if (elegidas?.plan !== plan) return escrito;
      return escrito.map((s, i) => ({ ...s, sedeId: elegidas.sedes[i] ?? null }));
    },
  };
}
