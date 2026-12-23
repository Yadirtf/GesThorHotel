import type { Fecha } from '@gesthor/dominio';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { usePausaSinUso } from '@/compartido/ui/use-pausa-sin-uso';
import { useEnVivo } from '@/funcionalidades/en-vivo';

import type { Calendario, ErrorCalendario } from '../dominio/calendario';
import { useServicioCalendario } from './contexto-calendario';

const PAUSA_MS = 30 * 60_000;

export interface LecturaCalendario {
  /** El último que se pudo leer; null si aún no hay ninguno. */
  readonly calendario: Calendario | null;
  readonly leidoEn: number;
  readonly error: ErrorCalendario | null;
}

/**
 * El calendario de esos días, que se vuelve a pedir cuando algo cambia, y cada tanto por si acaso, mientras la pestaña esté
 * a la vista y alguien la use. Si una consulta falla, lo último leído sigue a la vista con su hora, aunque sea de otros días.
 */
export function useCalendario(sedeId: string, desde: Fecha | undefined, noches: number) {
  const servicio = useServicioCalendario();
  const consultas = useQueryClient();
  const refrescar = useCallback(
    () => consultas.invalidateQueries({ queryKey: ['calendario', sedeId] }),
    [consultas, sedeId],
  );
  const enPausa = usePausaSinUso(PAUSA_MS, refrescar);
  const cadaMs = useEnVivo('calendario', sedeId, !enPausa, refrescar);
  // Vive lo que la pantalla: lleva nombres de huéspedes.
  const ultima = useRef<LecturaCalendario | null>(null);
  const queryKey = ['calendario', sedeId, desde ?? 'hoy', noches];
  const { data, isFetching, isPlaceholderData } = useQuery({
    queryKey,
    queryFn: async (): Promise<LecturaCalendario> => {
      const r = await servicio.ver(desde, noches);
      if (r.ok) {
        ultima.current = { calendario: r.valor, leidoEn: Date.now(), error: null };
        return ultima.current;
      }
      // Sin permiso no se sigue mostrando lo de antes.
      if (r.error === 'sin-permiso') ultima.current = null;
      return {
        calendario: ultima.current?.calendario ?? null,
        leidoEn: ultima.current?.leidoEn ?? 0,
        error: r.error,
      };
    },
    retry: false,
    // Lleva nombres de huéspedes: no queda guardado al salir de la pantalla.
    gcTime: 0,
    staleTime: 0,
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: enPausa ? false : cadaMs,
  });
  return {
    lectura: data,
    cargando: isFetching,
    cambiandoDias: isPlaceholderData,
    enPausa,
    refrescar,
  };
}
