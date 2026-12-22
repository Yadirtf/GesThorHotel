import { useMutation, useQuery } from '@tanstack/react-query';

import type { PoliticasElegidas } from '../dominio/politicas';
import { useCasosPoliticas } from './contexto-politicas';

/**
 * Se piden al abrir la pantalla y no se guardan: unas viejas se le dirían mal al huésped. Tampoco se vuelven a pedir
 * con la pantalla abierta: si fallara, se cerraría el formulario con lo que se está eligiendo.
 */
export function usePoliticas(sedeId: string) {
  const casos = useCasosPoliticas();
  return useQuery({
    queryKey: ['politicas', sedeId],
    queryFn: casos.consultar,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useGuardarPoliticas() {
  const casos = useCasosPoliticas();
  return useMutation({
    mutationFn: ({ version, elegidas }: { version: number; elegidas: PoliticasElegidas }) =>
      casos.guardar(version, elegidas),
  });
}
