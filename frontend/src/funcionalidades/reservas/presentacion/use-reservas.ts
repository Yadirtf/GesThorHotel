import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { exito, type Resultado } from '@gesthor/dominio';
import { useEffect, useState } from 'react';

import type {
  Cotizacion,
  ErrorReservas,
  Estadia,
  PaginaReservas,
  Reserva,
} from '../dominio/reserva';
import { useServicioReservas } from './contexto-reservas';

/** Para que la consulta por páginas distinga la primera que falla de una de las siguientes. */
export class FalloReservas extends Error {
  constructor(readonly causa: ErrorReservas) {
    super(causa.tipo);
  }
}

const claveUltimas = (sedeId: string) => ['reservas', 'ultimas', sedeId];
const claveNumero = (sedeId: string, numero: number | null) => [
  'reservas',
  'numero',
  sedeId,
  numero,
];

export function useUltimasReservas(sedeId: string) {
  const servicio = useServicioReservas();
  return useInfiniteQuery({
    queryKey: claveUltimas(sedeId),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const r = await servicio.ultimas(pageParam);
      if (!r.ok) throw new FalloReservas(r.error);
      return r.valor;
    },
    getNextPageParam: (ultima) => ultima.siguiente ?? undefined,
    retry: false,
    // Llevan nombres de huéspedes: no quedan guardadas al salir de la pantalla.
    gcTime: 0,
    refetchOnMount: 'always',
  });
}

/** La que se busca por su número. Lleva el nombre del huésped: tampoco queda guardada. */
export function useReservaPorNumero(sedeId: string, numero: number | null) {
  const servicio = useServicioReservas();
  return useQuery({
    queryKey: claveNumero(sedeId, numero),
    queryFn: () => (numero === null ? null : servicio.porNumero(numero)),
    enabled: numero !== null,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

/** Cómo quedó una reserva, donde se esté viendo: sin esperar a volver a preguntar. */
export function useAnotarReserva(sedeId: string) {
  const consultas = useQueryClient();
  return (reserva: Reserva) => {
    const cambiada = (previa: Reserva) =>
      previa.reservaId === reserva.reservaId ? reserva : previa;
    consultas.setQueryData<InfiniteData<PaginaReservas>>(
      claveUltimas(sedeId),
      (previas) =>
        previas && {
          ...previas,
          pages: previas.pages.map((p) => ({ ...p, reservas: p.reservas.map(cambiada) })),
        },
    );
    consultas.setQueryData(claveNumero(sedeId, reserva.numero), (previa) =>
      previa ? exito(reserva) : previa,
    );
  };
}

/** El último valor que lleva un momento quieto: no se pregunta por cada tecla. */
function useAsentado<T>(valor: T, clave: string, esperaMs: number): T | null {
  const [asentado, setAsentado] = useState({ clave, valor });
  useEffect(() => {
    const espera = window.setTimeout(() => {
      setAsentado({ clave, valor });
    }, esperaMs);
    return () => {
      window.clearTimeout(espera);
    };
    // La clave dice si el valor cambió: el objeto es nuevo en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, esperaMs]);
  return asentado.clave === clave ? asentado.valor : null;
}

const ESPERA_MS = 300;

/** Qué se puede ofrecer. Al cambiar algo no queda a la vista ningún precio de lo anterior. */
export function useCotizacion(sedeId: string, estadia: Estadia | null, personas: number) {
  const servicio = useServicioReservas();
  const clave = `${estadia?.entrada ?? ''}/${estadia?.salida ?? ''}/${personas}`;
  const asentada = useAsentado({ estadia, personas }, clave, ESPERA_MS);
  const lista = asentada?.estadia ? { estadia: asentada.estadia, personas } : null;
  const consultas = useQueryClient();
  const queryKey = ['reservas', 'cotizacion', sedeId, clave];
  const consulta = useQuery({
    queryKey,
    queryFn: async () => {
      if (!lista) return null;
      const r = await servicio.cotizar(lista.estadia, lista.personas);
      const previa = consultas.getQueryData<Resultado<Cotizacion, ErrorReservas> | null>(queryKey);
      // Un corte al volver a preguntar no quita lo que ya se está diciendo: al crearla, la API revisa el precio.
      return !r.ok && previa?.ok ? previa : r;
    },
    enabled: lista !== null,
    // Otra persona puede estar vendiendo lo mismo: siempre se pregunta.
    staleTime: 0,
    gcTime: 0,
    refetchInterval: 60_000,
  });
  return {
    respuesta: lista ? (consulta.data ?? null) : null,
    cargando: consulta.isFetching,
    reintentar: () => void consulta.refetch(),
  };
}
