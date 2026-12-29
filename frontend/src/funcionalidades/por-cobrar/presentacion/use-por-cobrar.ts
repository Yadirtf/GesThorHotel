import type { Resultado } from '@gesthor/dominio';
import { useQuery } from '@tanstack/react-query';

import type { ErrorVer, LoQueDeben } from '../dominio/estado-de-cuenta';
import { useServicioPorCobrar } from './contexto-por-cobrar';

/** Como excepción para que, si falla al volver a leer, lo último siga a la vista. */
export class FalloPorCobrar extends Error {
  constructor(readonly causa: ErrorVer) {
    super(causa);
  }
}
export const oFalla = async <T>(respuesta: Promise<Resultado<T, ErrorVer>>): Promise<T> => {
  const r = await respuesta;
  if (!r.ok) throw new FalloPorCobrar(r.error);
  return r.valor;
};
export const causaDe = (error: Error | null): ErrorVer | null =>
  error && (error instanceof FalloPorCobrar ? error.causa : 'inesperado');

export const claveEmpresas = (sedeId: string) => ['por-cobrar', sedeId, 'empresas'];

/** Lo que debe cada empresa, para la lista y para su ficha. */
export interface Deudas {
  /** Lo último que se pudo leer. */
  readonly leidas: LoQueDeben | null;
  /** Por qué no hay nada que mostrar. */
  readonly error: ErrorVer | null;
  /** Lo que se ve es de antes: no se pudo volver a leer. */
  readonly desactualizada: boolean;
  readonly cargando: boolean;
  readonly reintentar: () => void;
}

/** `ve`: si no puede ver las cuentas, no se pregunta. */
export function useLoQueDeben(sedeId: string, ve: boolean): Deudas {
  const servicio = useServicioPorCobrar();
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: claveEmpresas(sedeId),
    queryFn: () => oFalla(servicio.empresas()),
    enabled: ve,
    retry: false,
    staleTime: 0,
    ...{ refetchOnMount: 'always', refetchOnWindowFocus: 'always' },
  });
  const causa = causaDe(error);
  // Lo que alcanzó a ver con otro permiso sigue guardado: no se muestra.
  const leidas = ve && causa !== 'sin-permiso' ? (data ?? null) : null;
  return {
    leidas,
    error: leidas ? null : causa,
    desactualizada: leidas !== null && causa !== null,
    cargando: isFetching,
    reintentar: () => void refetch(),
  };
}
