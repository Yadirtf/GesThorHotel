import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { usePausaSinUso } from '@/compartido/ui/use-pausa-sin-uso';

import type { ErrorCaja, MiCaja, Respuesta } from '../dominio/caja';
import { useServicioCaja } from './contexto-caja';

/** Como excepción para que, si falla al volver a leer, lo último siga a la vista. */
export class FalloCaja extends Error {
  constructor(readonly causa: ErrorCaja) {
    super(causa);
  }
}
const oFalla = async <T>(respuesta: Respuesta<T>): Promise<T> => {
  const r = await respuesta;
  if (!r.ok) throw new FalloCaja(r.error);
  return r.valor;
};
export const causaDe = (error: Error | null): ErrorCaja | null =>
  error && (error instanceof FalloCaja ? error.causa : 'inesperado');

const CADA_MS = 60_000;
const PAUSA_MS = 30 * 60_000;
const SIEMPRE = {
  retry: false,
  staleTime: 0,
  gcTime: 5 * 60_000,
  refetchOnMount: 'always',
  refetchOnWindowFocus: 'always',
} as const;

/** Después de abrir, cerrar o cobrar: todo lo de la caja se vuelve a leer. */
export function useRefrescarCaja() {
  const consultas = useQueryClient();
  return useCallback(() => {
    // Lo de otra pantalla se olvida: al volver diría que la caja sigue como antes.
    consultas.removeQueries({ queryKey: ['caja'], type: 'inactive' });
    return consultas.invalidateQueries({ queryKey: ['caja'] });
  }, [consultas]);
}

/** Lo que respondió al abrir ya dice cómo quedó: se muestra aunque no se pueda volver a leer. */
export function usePonerMiCaja() {
  const consultas = useQueryClient();
  return (caja: MiCaja) => {
    consultas.setQueriesData(
      {
        type: 'active',
        predicate: ({ queryKey }) => queryKey[0] === 'caja' && queryKey[2] === 'mia',
      },
      caja,
    );
  };
}

export function useMiCaja(sedeId: string, cadaMs: number | false = false) {
  const servicio = useServicioCaja();
  return useQuery({
    queryKey: ['caja', sedeId, 'mia'],
    queryFn: () => oFalla(servicio.mia()),
    ...SIEMPRE,
    refetchInterval: cadaMs,
  });
}

/** Mi caja en su pantalla: se vuelve a leer sola mientras alguien la usa. */
export function useMiCajaAlDia(sedeId: string) {
  const refrescar = useRefrescarCaja();
  const enPausa = usePausaSinUso(PAUSA_MS, refrescar);
  const consulta = useMiCaja(sedeId, enPausa ? false : CADA_MS);
  return { ...consulta, enPausa, refrescar };
}

export function useTurno(sedeId: string, turnoId: string) {
  const servicio = useServicioCaja();
  return useQuery({
    queryKey: ['caja', sedeId, 'turno', turnoId],
    queryFn: () => oFalla(servicio.turno(turnoId)),
    ...SIEMPRE,
    // Mientras se cuenta no se vuelve a leer: cerrarla dice si cambió.
    refetchOnWindowFocus: false,
  });
}

export function useTurnos(sedeId: string, estado: 'abiertas' | 'cerradas') {
  const servicio = useServicioCaja();
  return useInfiniteQuery({
    queryKey: ['caja', sedeId, 'turnos', estado],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      oFalla(servicio.turnos({ estado, ...(pageParam ? { cursor: pageParam } : {}) })),
    getNextPageParam: (ultima) => ultima.siguiente ?? undefined,
    ...SIEMPRE,
  });
}
