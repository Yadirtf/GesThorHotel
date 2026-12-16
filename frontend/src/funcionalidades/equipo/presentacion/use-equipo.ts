import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Resultado } from '@gesthor/dominio';

import type { ErrorEquipo } from '../dominio/equipo';
import { useCasosEquipo } from './contexto-equipo';

/** Las claves llevan la sede: al cambiar de sede, la lista se vuelve a pedir con su cabecera. */
export const claveEquipo = (sedeId: string) => ['equipo', sedeId] as const;
const clavePendientes = (sedeId: string) => ['equipo', sedeId, 'invitaciones'] as const;

export function useMiembros(sedeId: string) {
  const casos = useCasosEquipo();
  return useQuery({ queryKey: claveEquipo(sedeId), queryFn: () => casos.listar() });
}

export function usePendientes(sedeId: string, habilitada: boolean) {
  const casos = useCasosEquipo();
  return useQuery({
    queryKey: clavePendientes(sedeId),
    queryFn: () => casos.pendientes(),
    enabled: habilitada,
  });
}

/**
 * Una acción sobre el equipo. Al terminar bien, vuelve a pedir la lista y las invitaciones: lo que se ve es
 * siempre lo que hay en la base, no una suposición.
 */
export function useAccionEquipo<E, T>(
  sedeId: string,
  accion: (entrada: E) => Promise<Resultado<T, ErrorEquipo>>,
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    // Un enlace de invitación trae su token: no se guarda en el caché cuando la pantalla se cierra.
    gcTime: 0,
    onSuccess: async (resultado) => {
      if (resultado.ok) await consultas.invalidateQueries({ queryKey: claveEquipo(sedeId) });
    },
  });
}
