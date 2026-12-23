import { useQuery } from '@tanstack/react-query';

import { useServicioPago } from './contexto-pago';

/** Qué tiene contratado el hotel. No se guarda al salir: tras un pago resuelto no debe seguir «en proceso». */
export function useMiPlan() {
  const { miPlan } = useServicioPago();
  return useQuery({ queryKey: ['pago-plan', 'mi-plan'], queryFn: miPlan, gcTime: 0 });
}
