import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Resultado } from '@gesthor/dominio';

import type { ErrorMiPin } from '../dominio/mi-pin';
import { useCasosPin } from './contexto-pin';

const claveMiPin = ['pin', 'mio'] as const;

export function useMiPin() {
  const casos = useCasosPin();
  return useQuery({ queryKey: claveMiPin, queryFn: () => casos.estado() });
}

/** Guardar o quitar. `alLograr` va aquí y no en `mutate`: el diálogo puede cerrarse antes de la respuesta. */
export function useAccionPin<E>(
  accion: (entrada: E) => Promise<Resultado<void, ErrorMiPin>>,
  alLograr: () => void,
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    // Lleva la contraseña y el PIN: no quedan en el caché.
    gcTime: 0,
    onSuccess: async (r) => {
      if (!r.ok) return;
      alLograr();
      await consultas.invalidateQueries({ queryKey: claveMiPin });
    },
  });
}
