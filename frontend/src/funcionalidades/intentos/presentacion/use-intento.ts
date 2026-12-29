import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Intento } from '@/compartido/dominio/intento';
import type { IntentoGuardado, Pedido } from '@/compartido/ui/use-anotar';

/** El último intento. Vive en memoria mientras dure la sesión: irse de la página no resuelve si quedó. Al salir se borra. */
export function useIntento<P extends Pedido, E extends string>(
  /** De qué cuenta se trata. */
  clave: string,
  que: string,
): IntentoGuardado<P, E> {
  type Guardado = Intento<P, E> | null;
  const consultas = useQueryClient();
  const queryKey = ['intentos', clave, que];
  const { data } = useQuery<Guardado>({
    queryKey,
    queryFn: skipToken,
    initialData: null,
    staleTime: Infinity,
    gcTime: Infinity,
    structuralSharing: false,
  });
  return {
    intento: data ?? null,
    guardar: (intento) => {
      consultas.setQueryData<Guardado>(queryKey, intento);
    },
    resolver: (pedido, cambio) => {
      consultas.setQueryData<Guardado>(queryKey, (previo) =>
        previo?.pedido === pedido ? cambio(previo) : previo,
      );
    },
  };
}
