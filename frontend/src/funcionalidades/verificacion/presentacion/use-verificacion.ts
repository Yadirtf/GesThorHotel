import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Resultado } from '@gesthor/dominio';

import type { ErrorVerificacion } from '../dominio/verificacion';
import { useCasosVerificacion } from './contexto-verificacion';

const claveEstado = ['verificacion', 'estado'] as const;

export function useEstadoVerificacion() {
  const casos = useCasosVerificacion();
  return useQuery({ queryKey: claveEstado, queryFn: () => casos.estado() });
}

/**
 * Una acción sobre la verificación. Lo que devuelve (códigos, el secreto del celular nuevo) se ve una sola
 * vez: no queda en el caché. Al salir bien, vuelve a pedir el estado.
 */
export function useAccionVerificacion<E, T>(
  accion: (entrada: E) => Promise<Resultado<T, ErrorVerificacion>>,
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    gcTime: 0,
    onSuccess: async (r) => {
      if (r.ok) await consultas.invalidateQueries({ queryKey: claveEstado });
    },
  });
}
