import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSesion } from '@/funcionalidades/sesion';
import type { Resultado } from '@gesthor/dominio';

import type { ErrorDispositivos } from '../dominio/dispositivo';
import { useCasosDispositivos } from './contexto-dispositivos';

const claveDispositivos = (sedeId: string) => ['dispositivos', sedeId] as const;

export function useDispositivos(sedeId: string) {
  const casos = useCasosDispositivos();
  return useQuery({ queryKey: claveDispositivos(sedeId), queryFn: () => casos.listar() });
}

/**
 * Marcar o quitar. Al terminar bien refresca la lista y la sesión: si fue este dispositivo, el cierre por falta de uso
 * empieza o deja de contar ya, sin volver a entrar. `alLograr` va aquí y no en `mutate`: al refrescar la lista, quien
 * llamó puede desaparecer y nadie diría que salió bien.
 */
export function useAccionDispositivos<E>(
  sedeId: string,
  accion: (entrada: E) => Promise<Resultado<void, ErrorDispositivos>>,
  alLograr: () => void,
) {
  const consultas = useQueryClient();
  const { actualizarPerfil } = useSesion();
  return useMutation({
    mutationFn: accion,
    onSuccess: async (r) => {
      // Si ya no estaba, la lista a la vista es vieja.
      if (!r.ok && r.error.tipo !== 'no-encontrado') return;
      if (r.ok) alLograr();
      await Promise.all([
        consultas.invalidateQueries({ queryKey: claveDispositivos(sedeId) }),
        actualizarPerfil(),
      ]);
    },
  });
}
