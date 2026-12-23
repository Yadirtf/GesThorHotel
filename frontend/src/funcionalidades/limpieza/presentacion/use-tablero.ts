import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { usePausaSinUso } from '@/compartido/ui/use-pausa-sin-uso';
import { useEnVivo } from '@/funcionalidades/en-vivo';

import type { ErrorLimpieza, EstadoLimpieza, Tablero } from '../dominio/estado-limpieza';
import { conEstado } from '../dominio/tablero';
import { useCasosLimpieza } from './contexto-limpieza';

const PAUSA_MS = 30 * 60_000;

export interface Lectura {
  /** El último que se pudo leer; null si aún no hay ninguno. */
  readonly tablero: Tablero | null;
  readonly leidoEn: number;
  readonly error: ErrorLimpieza | null;
}

/** Cómo se lee el tablero de una sede, para todo el que lo muestre. Si falla, conserva lo último leído. */
export function useLeerTablero(sedeId: string) {
  const casos = useCasosLimpieza();
  const consultas = useQueryClient();
  const queryKey = ['limpieza', sedeId];
  return {
    queryKey,
    queryFn: async (): Promise<Lectura> => {
      const r = await casos.consultar();
      if (r.ok) return { tablero: r.valor, leidoEn: Date.now(), error: null };
      const previa = consultas.getQueryData<Lectura>(queryKey);
      return {
        // Sin permiso no se sigue mostrando lo de antes.
        tablero: r.error.tipo === 'sin-permiso' ? null : (previa?.tablero ?? null),
        leidoEn: previa?.leidoEn ?? 0,
        error: r.error,
      };
    },
    retry: false,
  } as const;
}

/**
 * El tablero en vivo: se vuelve a pedir cuando algo cambia, y cada tanto por si acaso, mientras la pestaña esté a la vista y alguien la
 * use. Si una
 * consulta falla, lo último leído sigue a la vista con su hora.
 */
export function useTablero(sedeId: string) {
  const consultas = useQueryClient();
  const refrescar = useCallback(
    () => consultas.invalidateQueries({ queryKey: ['limpieza', sedeId] }),
    [consultas, sedeId],
  );
  const enPausa = usePausaSinUso(PAUSA_MS, refrescar);
  const cadaMs = useEnVivo('limpieza', sedeId, !enPausa, refrescar);
  const { data, isFetching } = useQuery({
    ...useLeerTablero(sedeId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: enPausa ? false : cadaMs,
  });
  return { lectura: data, cargando: isFetching, enPausa, refrescar };
}

/** Pone en el tablero lo que la API acaba de aceptar, sin que una consulta que venía en camino lo pise. */
export function useAnotarEnTablero(sedeId: string) {
  const consultas = useQueryClient();
  return useCallback(
    async (habitacionId: string, estado: EstadoLimpieza) => {
      const queryKey = ['limpieza', sedeId];
      await consultas.cancelQueries({ queryKey });
      consultas.setQueryData<Lectura>(queryKey, (previa) =>
        previa?.tablero
          ? { ...previa, tablero: conEstado(previa.tablero, habitacionId, estado) }
          : previa,
      );
      void consultas.invalidateQueries({ queryKey });
    },
    [consultas, sedeId],
  );
}
