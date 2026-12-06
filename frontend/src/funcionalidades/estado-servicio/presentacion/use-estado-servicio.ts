import { useQuery } from '@tanstack/react-query';

import { useConsultarEstadoServicio } from './contexto-estado-servicio';

export const CLAVE_ESTADO_SERVICIO = ['estado-servicio'] as const;
const INTERVALO_REFRESCO_MS = 60_000;

/**
 * Consulta el estado del servicio con TanStack Query. El caso de uso nunca lanza:
 * el `Resultado` (éxito o error de dominio) llega completo como `data`.
 */
export function useEstadoServicio() {
  const consultarEstadoServicio = useConsultarEstadoServicio();
  return useQuery({
    queryKey: CLAVE_ESTADO_SERVICIO,
    queryFn: () => consultarEstadoServicio(),
    refetchInterval: INTERVALO_REFRESCO_MS,
  });
}
