import {
  type InfiniteData,
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { exito } from '@gesthor/dominio';

import type { ErrorReservas, PaginaReservas, Reserva } from '../dominio/reserva';
import { useServicioReservas } from './contexto-reservas';

/** Para que la consulta por páginas distinga la primera que falla de una de las siguientes. */
export class FalloReservas extends Error {
  constructor(readonly causa: ErrorReservas) {
    super(causa.tipo);
  }
}

/** Lo que otra funcionalidad lee de las reservas de la sede: se vuelve a leer cuando una cambia. */
export const claveDeReservas = (sedeId: string) => ['reservas', 'derivado', sedeId];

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

/**
 * La de una cuenta (#86). `leidoEn` es de cuándo es la cuenta: se vuelve a leer con ella, por si la movieron o cancelaron.
 */
export function useReservaPorId(sedeId: string, reservaId: string, leidoEn = 0) {
  const servicio = useServicioReservas();
  return useQuery({
    queryKey: ['reservas', 'id', sedeId, reservaId, leidoEn],
    queryFn: () => servicio.porId(reservaId),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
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
    void consultas.invalidateQueries({ queryKey: claveDeReservas(sedeId) });
    // Su grupo suma otra cosa y puede quedar vacío.
    if (reserva.grupo) {
      void consultas.invalidateQueries({ queryKey: ['reservas', 'grupo', sedeId] });
      void consultas.invalidateQueries({ queryKey: ['reservas', 'grupos', sedeId] });
    }
    consultas.setQueryData(claveNumero(sedeId, reserva.numero), (previa) =>
      previa ? exito(reserva) : previa,
    );
  };
}
