import { useQuery } from '@tanstack/react-query';

import { useServicioReservas } from '../contexto-reservas';

/** Los que no han terminado. Llevan nombres: no quedan guardados al salir de la pantalla. */
export function useGrupos(sedeId: string) {
  const servicio = useServicioReservas();
  return useQuery({
    queryKey: ['reservas', 'grupos', sedeId],
    queryFn: () => servicio.grupos(),
    staleTime: 0,
    gcTime: 0,
  });
}

export function useGrupo(sedeId: string, grupoId: string) {
  const servicio = useServicioReservas();
  return useQuery({
    queryKey: ['reservas', 'grupo', sedeId, grupoId],
    queryFn: () => servicio.grupo(grupoId),
    staleTime: 0,
    gcTime: 0,
  });
}
