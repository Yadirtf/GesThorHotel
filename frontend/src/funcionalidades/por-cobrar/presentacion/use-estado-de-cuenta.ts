import type { Dinero } from '@gesthor/dominio';
import { type InfiniteData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { usePausaSinUso } from '@/compartido/ui/use-pausa-sin-uso';

import type { EstadoDeCuenta } from '../dominio/estado-de-cuenta';
import { useServicioPorCobrar } from './contexto-por-cobrar';
import { causaDe, claveEmpresas, oFalla } from './use-por-cobrar';

const PAUSA_MS = 30 * 60_000;
const CADA_MS = 60_000;
type Pagina = EstadoDeCuenta & { readonly leidoEn: number };

/** Lo que se le ha pasado y lo que ha pagado, por páginas. Se vuelve a leer solo; si falla, lo último sigue a la vista. */
export function useEstadoDeCuenta(sedeId: string, companiaId: string) {
  const servicio = useServicioPorCobrar();
  const consultas = useQueryClient();
  const refrescar = useCallback(
    () => consultas.invalidateQueries({ queryKey: ['por-cobrar', sedeId, 'estado', companiaId] }),
    [consultas, sedeId, companiaId],
  );
  const enPausa = usePausaSinUso(PAUSA_MS, refrescar);
  const consulta = useInfiniteQuery({
    queryKey: ['por-cobrar', sedeId, 'estado', companiaId],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }): Promise<Pagina> => {
      // La hora de antes de preguntar: lo que se mande entretanto puede no estar en la respuesta.
      const leidoEn = Date.now();
      return { ...(await oFalla(servicio.estado(companiaId, pageParam))), leidoEn };
    },
    getNextPageParam: (ultima) => ultima.siguiente ?? undefined,
    retry: false,
    ...{ staleTime: 0, gcTime: 0 },
    ...{ refetchOnMount: 'always', refetchOnWindowFocus: 'always' },
    refetchInterval: enPausa ? false : CADA_MS,
  });
  const error = causaDe(consulta.error);
  const paginas = error === 'sin-permiso' || error === 'no-encontrada' ? [] : consulta.data?.pages;
  const primera = paginas?.[0];
  /** Lo que respondió al anotar: el saldo se ve ya, y el renglón cuando se vuelva a leer. */
  const anotar = useCallback(
    async (saldoEnSede: Dinero) => {
      const queryKey = ['por-cobrar', sedeId, 'estado', companiaId];
      await consultas.cancelQueries({ queryKey });
      consultas.setQueryData<InfiniteData<Pagina>>(
        queryKey,
        (antes) =>
          antes && {
            ...antes,
            pages: antes.pages.map((p) => ({
              ...p,
              saldo: p.saldo.restar(p.saldoEnSede).sumar(saldoEnSede),
              saldoEnSede,
            })),
          },
      );
      void refrescar();
      void consultas.invalidateQueries({ queryKey: claveEmpresas(sedeId) });
    },
    [consultas, sedeId, companiaId, refrescar],
  );
  return {
    clave: `por-cobrar/${sedeId}/${companiaId}`,
    /** null: aún no hay nada que mostrar. */
    leido: primera
      ? { ...primera, renglones: paginas.flatMap(({ renglones }) => renglones) }
      : null,
    ...{ leidoEn: primera?.leidoEn ?? 0, error, enPausa, refrescar, anotar },
    cargando: consulta.isFetching && !consulta.isFetchingNextPage,
    mas: {
      hay: consulta.hasNextPage,
      trayendo: consulta.isFetchingNextPage,
      fallo: consulta.isFetchNextPageError,
      traer: () => void consulta.fetchNextPage({ cancelRefetch: false }),
    },
  };
}
export type EstadoLeido = ReturnType<typeof useEstadoDeCuenta>;
