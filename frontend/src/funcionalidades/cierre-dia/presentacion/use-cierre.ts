import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { Cierre, ErrorCierre } from '../dominio/cierre';
import { useServicioCierre } from './contexto-cierre';

/** Como excepción para que, si falla al volver a leer, lo último siga a la vista. */
class FalloCierre extends Error {
  constructor(readonly causa: ErrorCierre) {
    super(causa);
  }
}
/** Ya no puede verlo: lo que estaba a la vista se quita. */
export const yaNoPuede = (causa: ErrorCierre | null): boolean =>
  causa === 'sin-permiso' || causa === 'pide-contrasena';
export const causaDe = (error: Error | null): ErrorCierre | null =>
  error && (error instanceof FalloCierre ? error.causa : 'inesperado');

const CADA_MS = 5 * 60_000;
const claveDe = (sedeId: string) => ['cierre-dia', sedeId] as const;

/** `quieto`: se está confirmando o no se sabe si quedó; lo que se ve no debe cambiar. */
export function useCierre(sedeId: string, quieto = false) {
  const servicio = useServicioCierre();
  return useQuery({
    queryKey: claveDe(sedeId),
    queryFn: async () => {
      const r = await servicio.ver();
      if (!r.ok) throw new FalloCierre(r.error);
      return r.valor;
    },
    retry: false,
    staleTime: 0,
    gcTime: 5 * 60_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: quieto ? false : 'always',
    refetchOnReconnect: quieto ? false : 'always',
    refetchInterval: quieto ? false : CADA_MS,
  });
}

export function useReleerCierre(sedeId: string): () => void {
  const consultas = useQueryClient();
  return () => void consultas.invalidateQueries({ queryKey: claveDe(sedeId) });
}

/** Cerrar responde cómo quedó todo, y las noches de quienes no llegaron quedaron libres. */
export function usePonerCierre(sedeId: string): (cierre: Cierre) => Promise<void> {
  const consultas = useQueryClient();
  return useCallback(
    async (cierre) => {
      // Una lectura de antes no pisa cómo quedó, y si la sesión se cerró mientras tanto no se guarda nada.
      await consultas.cancelQueries({ queryKey: claveDe(sedeId) });
      consultas.setQueryData<Cierre>(claveDe(sedeId), (previo) => previo && cierre);
      for (const queryKey of [['reservas'], ['calendario', sedeId], ['cuenta', sedeId]]) {
        void consultas.invalidateQueries({ queryKey });
      }
    },
    [consultas, sedeId],
  );
}
