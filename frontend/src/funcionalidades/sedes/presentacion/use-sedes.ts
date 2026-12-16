import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Resultado } from '@gesthor/dominio';
import { useRefrescarAcceso } from '@/funcionalidades/acceso';

import type { ErrorSedes } from '../dominio/sede';
import { useCasosSedes } from './contexto-sedes';

/** Las sedes son de toda la empresa: no cambian con la sede en la que se trabaja. */
const CLAVE_SEDES = ['sedes'] as const;

export function useSedes() {
  const casos = useCasosSedes();
  return useQuery({ queryKey: CLAVE_SEDES, queryFn: () => casos.listar() });
}

/**
 * Una acción sobre las sedes. Al terminar bien vuelve a pedir la lista y el acceso: el selector de sede y los
 * permisos muestran lo que hay en la base (una sede nueva aparece, una desactivada desaparece).
 */
export function useAccionSedes<E, T>(
  accion: (entrada: E) => Promise<Resultado<T, ErrorSedes>>,
  { refrescarAcceso = true }: { readonly refrescarAcceso?: boolean } = {},
) {
  const consultas = useQueryClient();
  const refrescar = useRefrescarAcceso();
  return useMutation({
    mutationFn: accion,
    onSuccess: async (resultado) => {
      if (!resultado.ok) return;
      await Promise.all([
        consultas.invalidateQueries({ queryKey: CLAVE_SEDES }),
        refrescarAcceso ? refrescar() : null,
      ]);
    },
  });
}
