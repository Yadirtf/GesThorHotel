import { useQuery } from '@tanstack/react-query';

import { type ErrorDeHabitacion, loImpide } from '../../dominio/cambio-habitacion';
import { useServicioReservas } from '../contexto-reservas';
import { CADA_MS } from '../sin-reserva/use-para-hoy';

class FalloAlLeer extends Error {
  constructor(readonly causa: ErrorDeHabitacion) {
    super(causa);
  }
}

/** Dónde está y a cuáles puede pasar. Se relee sola: mientras se decide, limpian o toman alguna. */
export function usePrepararCambio(sedeId: string, reservaId: string) {
  const servicio = useServicioReservas();
  const consulta = useQuery({
    queryKey: ['reservas', 'cambio-de-habitacion', sedeId, reservaId],
    queryFn: async () => {
      const r = await servicio.prepararCambioDeHabitacion(reservaId);
      if (!r.ok) throw new FalloAlLeer(r.error);
      return r.valor;
    },
    retry: false,
    // Lleva el nombre del huésped: no queda guardada al salir de la pantalla.
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: ({ state: { error } }) =>
      error instanceof FalloAlLeer && (error.causa === 'sin-permiso' || loImpide(error.causa))
        ? false
        : CADA_MS,
  });
  const { error } = consulta;
  return {
    preparacion: consulta.data ?? null,
    error: error instanceof FalloAlLeer ? error.causa : error ? ('inesperado' as const) : null,
    cargando: consulta.isFetching,
    releer: async () => {
      await consulta.refetch();
    },
  };
}
