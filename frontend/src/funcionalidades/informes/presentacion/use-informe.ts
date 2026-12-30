import { useQuery } from '@tanstack/react-query';

import type { Resultado } from '@gesthor/dominio';

import type { ErrorInforme } from '@/compartido/dominio/informe';

/** Como excepción para que, si falla al actualizar, las cifras de antes sigan a la vista. */
export class FalloInforme extends Error {
  constructor(readonly causa: ErrorInforme) {
    super(causa);
  }
}
export const causaDe = (error: Error | null): ErrorInforme | null =>
  error && (error instanceof FalloInforme ? error.causa : 'inesperado');

/**
 * Cómo se lee un informe: al abrirlo y al tocar «Actualizar», nunca solo. Cuesta más que las demás consultas, y si está
 * ocupado, reintentar por su cuenta alargaría la fila.
 */
export const OPCIONES_INFORME = {
  retry: false,
  gcTime: 5 * 60_000,
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

export function useInforme<T>(
  clave: readonly unknown[],
  pedir: () => Promise<Resultado<T, ErrorInforme>>,
) {
  return useQuery({
    queryKey: ['informes', ...clave],
    queryFn: async () => {
      const r = await pedir();
      if (!r.ok) throw new FalloInforme(r.error);
      return r.valor;
    },
    ...OPCIONES_INFORME,
  });
}
