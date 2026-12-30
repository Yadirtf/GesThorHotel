import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { ErrorClientes, FichaCliente, Respuesta } from '../dominio/cliente';
import type { Hotel } from '../dominio/cortesia';
import { useClientes } from './contexto-clientes';

/** Para que la consulta sepa por qué falló. */
export class FalloClientes extends Error {
  constructor(readonly causa: ErrorClientes) {
    super(causa.tipo);
  }
}
export const causaDe = (error: Error): ErrorClientes =>
  error instanceof FalloClientes ? error.causa : { tipo: 'inesperado' };

/** Con esto, lo que se había traído ya no se debe ver, y volver a pedirlo no cambia nada. */
const SIN_VUELTA: readonly ErrorClientes['tipo'][] = ['inexistente', 'sin-permiso', 'sin-sesion'];
export const sinVuelta = (error: ErrorClientes): boolean => SIN_VUELTA.includes(error.tipo);

/** Lo que se puede mostrar de una consulta: si falla al releer, lo de antes sigue, salvo que ya no corresponda. */
export function aLaVista<T>({ data, error }: { data: T | undefined; error: Error | null }) {
  const causa = error && causaDe(error);
  return { datos: causa && sinVuelta(causa) ? undefined : data, causa };
}

async function abrir<T>(respuesta: Respuesta<T>): Promise<T> {
  const r = await respuesta;
  if (!r.ok) throw new FalloClientes(r.error);
  return r.valor;
}

const CLAVE = 'clientes';
/** Fresco cada vez que se abre, y quieto mientras se lee. Se guarda para volver de una ficha al mismo punto. */
const AL_ABRIR = {
  retry: false,
  gcTime: 5 * 60_000,
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

export function useListaClientes() {
  const { listar } = useClientes();
  return useInfiniteQuery({
    queryKey: [CLAVE, 'lista'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => abrir(listar(pageParam)),
    getNextPageParam: (ultima) => ultima.siguiente ?? undefined,
    ...AL_ABRIR,
  });
}

export function useFicha(hotelId: string) {
  const { ver } = useClientes();
  return useQuery({
    queryKey: [CLAVE, 'ficha', hotelId],
    queryFn: () => abrir(ver(hotelId)),
    ...AL_ABRIR,
  });
}

/**
 * Vuelve a pedir la ficha, y termina cuando ya llegó. Con el hotel que devolvió la API al darle o retirarle algo, las
 * sedes quedan al día aunque esa relectura falle.
 */
export function useReleerFicha(hotelId: string): (quedo?: Hotel) => Promise<void> {
  const consultas = useQueryClient();
  return useCallback(
    (quedo) => {
      const queryKey = [CLAVE, 'ficha', hotelId];
      if (quedo) {
        consultas.setQueryData<FichaCliente>(queryKey, (f) => f && { ...f, sedes: quedo.sedes });
      }
      return consultas.invalidateQueries({ queryKey });
    },
    [consultas, hotelId],
  );
}
