import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

/**
 * Un dato que sobrevive al cambiar de pantalla pero nunca se escribe en el equipo: vive en el caché de consultas, que se
 * borra al cerrar la sesión. `minutos` es cuánto dura sin que ninguna pantalla lo use.
 */
export function useEnMemoria<T>(
  clave: string,
  inicial: () => T,
  minutos: number,
): readonly [T, (cambiar: (previo: T) => T) => void] {
  const consultas = useQueryClient();
  const { data } = useQuery<T>({
    queryKey: ['en-memoria', clave],
    queryFn: skipToken,
    initialData: inicial,
    staleTime: Infinity,
    gcTime: minutos * 60_000,
  });
  const cambiar = useCallback(
    (como: (previo: T) => T) => {
      // Si ya no está, la sesión se cerró: lo que llegue después no es de nadie.
      consultas.setQueryData<T>(['en-memoria', clave], (previo) =>
        previo === undefined ? undefined : como(previo),
      );
    },
    [consultas, clave],
  );
  return [data as T, cambiar];
}
