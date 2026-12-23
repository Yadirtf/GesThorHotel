import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { usePausaSinUso } from '@/compartido/ui/use-pausa-sin-uso';
import { useEnVivo } from '@/funcionalidades/en-vivo';

import type { ErrorLimpieza, Respuesta } from '../dominio/estado-limpieza';

const PAUSA_MS = 30 * 60_000;

export interface Lectura<T> {
  /** Lo último que se pudo leer; null si aún no hay nada. */
  readonly datos: T | null;
  readonly leidoEn: number;
  readonly error: ErrorLimpieza | null;
}

/** Cómo se lee, para todo el que lo muestre. Si falla, conserva lo último leído. */
export function useOpcionesLectura<T>(queryKey: readonly string[], leer: () => Respuesta<T>) {
  const consultas = useQueryClient();
  return {
    queryKey,
    queryFn: async (): Promise<Lectura<T>> => {
      const r = await leer();
      if (r.ok) return { datos: r.valor, leidoEn: Date.now(), error: null };
      const previa = consultas.getQueryData<Lectura<T>>(queryKey);
      return {
        // Sin permiso no se sigue mostrando lo de antes.
        datos: r.error.tipo === 'sin-permiso' ? null : (previa?.datos ?? null),
        leidoEn: previa?.leidoEn ?? 0,
        error: r.error,
      };
    },
    retry: false,
  } as const;
}

/**
 * Lo de la limpieza en vivo: se vuelve a pedir cuando algo cambia, y cada tanto por si acaso, mientras la pestaña esté a la vista y
 * alguien la use. Si una consulta falla, lo último leído sigue a la vista con su hora.
 */
export function useLecturaEnVivo<T>(
  sedeId: string,
  opciones: ReturnType<typeof useOpcionesLectura<T>>,
) {
  const consultas = useQueryClient();
  const refrescar = useCallback(
    () => consultas.invalidateQueries({ queryKey: ['limpieza', sedeId] }),
    [consultas, sedeId],
  );
  const enPausa = usePausaSinUso(PAUSA_MS, refrescar);
  const cadaMs = useEnVivo('limpieza', sedeId, !enPausa, refrescar);
  const { data, isFetching } = useQuery({
    ...opciones,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: enPausa ? false : cadaMs,
  });
  return { lectura: data, cargando: isFetching, enPausa, refrescar };
}
