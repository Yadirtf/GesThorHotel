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
 * Se pide al abrir y no se guarda: el registro cambia solo. Tampoco se vuelve a pedir con la pantalla abierta, porque
 * movería la lista mientras se lee.
 */
export function useActividad(consulta: Consulta | null) {
  const servicio = useServicioActividad();
  return useInfiniteQuery({
    queryKey: ['actividad', consulta],
    enabled: consulta !== null,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      if (!consulta) throw new FalloActividad({ tipo: 'inesperado' });
      const r = await servicio.consultar({
        ...consulta,
        ...(pageParam ? { cursor: pageParam } : {}),
      });
      if (!r.ok) throw new FalloActividad(r.error);
      return r.valor;
    },
    getNextPageParam: (ultima) => ultima.siguiente ?? undefined,
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
