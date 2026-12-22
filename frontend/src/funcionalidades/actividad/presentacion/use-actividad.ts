import { useInfiniteQuery } from '@tanstack/react-query';

import type { Consulta, ErrorActividad } from '../dominio/actividad';
import { useServicioActividad } from './contexto-actividad';

/** Para que la consulta por páginas distinga la primera que falla de una de las siguientes. */
export class FalloActividad extends Error {
  constructor(readonly causa: ErrorActividad) {
    super(causa.tipo);
  }
}

/**
 * Se pide cada vez que se abre, porque el registro cambia solo; lo ya traído se guarda unos minutos para que al volver
 * de una ficha la lista siga donde estaba. Con la pantalla abierta no se vuelve a pedir: se movería mientras se lee.
 */
export function useActividad(consulta: Consulta) {
  const servicio = useServicioActividad();
  return useInfiniteQuery({
    queryKey: ['actividad', consulta],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const r = await servicio.consultar({
        ...consulta,
        ...(pageParam ? { cursor: pageParam } : {}),
      });
      if (!r.ok) throw new FalloActividad(r.error);
      return r.valor;
    },
    getNextPageParam: (ultima) => ultima.siguiente ?? undefined,
    retry: false,
    gcTime: 5 * 60_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
