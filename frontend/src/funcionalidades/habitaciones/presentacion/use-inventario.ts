import type { Resultado } from '@gesthor/dominio';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { ErrorInventario, Inventario } from '../dominio/inventario';
import { useCasosInventario } from './contexto-inventario';

/** Por sede: al cambiar de sede nunca se ven, ni un instante, las habitaciones de la otra. */
const claveInventario = (sedeId: string) => ['habitaciones', sedeId] as const;

type Consultado = Resultado<Inventario, ErrorInventario>;

/**
 * Si volver a pedirlo falla (se cayó el internet), sigue lo último que llegó: un formulario a medio llenar no
 * desaparece por eso.
 */
export function useInventario(sedeId: string) {
  const casos = useCasosInventario();
  const consultas = useQueryClient();
  const queryKey = claveInventario(sedeId);
  return useQuery({
    queryKey,
    queryFn: async (): Promise<Consultado> => {
      const nuevo = await casos.consultar();
      if (nuevo.ok || nuevo.error.tipo === 'sin-permiso') return nuevo;
      const previo = consultas.getQueryData<Consultado>(queryKey);
      return previo?.ok ? previo : nuevo;
    },
  });
}

/** Vuelve a pedirlo cuando se sabe que cambió por otro lado, aunque ninguna pantalla lo esté mostrando. */
export function useRefrescarInventario(sedeId: string): () => Promise<void> {
  const consultas = useQueryClient();
  return useCallback(
    () => consultas.invalidateQueries({ queryKey: claveInventario(sedeId), refetchType: 'all' }),
    [consultas, sedeId],
  );
}

/**
 * Un cambio del inventario. Al terminar vuelve a pedirlo; también si la API lo rechaza, porque casi siempre es
 * que otra persona lo cambió primero y la pantalla mostraba algo viejo.
 */
export function useAccionInventario<E, T>(
  sedeId: string,
  accion: (entrada: E) => Promise<Resultado<T, ErrorInventario>>,
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSuccess: async (resultado) => {
      if (!resultado.ok && resultado.error.tipo === 'sin-conexion') return;
      const alDia = consultas.invalidateQueries({ queryKey: claveInventario(sedeId) });
      // Con un error no se espera: se dice de una vez, y lo demás se actualiza por detrás.
      if (resultado.ok) await alDia;
    },
  });
}
