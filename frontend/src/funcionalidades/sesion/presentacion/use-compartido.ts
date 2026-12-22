import { useQuery } from '@tanstack/react-query';

import { useSesion } from './contexto-sesion';

/** Quiénes entran con PIN aquí (#66). Fuera de un dispositivo compartido ni siquiera pregunta. */
export function useCompartido() {
  const { pareceCompartido, personas } = useSesion();
  const consulta = useQuery({
    queryKey: ['sesion', 'personas'],
    queryFn: personas,
    enabled: pareceCompartido(),
    // Alguien pudo crear su PIN hace un momento: la lista se pide cada vez que se llega.
    gcTime: 0,
  });
  return { compartido: consulta.data ?? null, cargando: consulta.isLoading };
}
