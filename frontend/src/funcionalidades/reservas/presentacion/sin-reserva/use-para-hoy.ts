import { useQuery } from '@tanstack/react-query';

import type { Estadia } from '../../dominio/reserva';
import type { ErrorSinReserva } from '../../dominio/sin-reserva';
import { useServicioReservas } from '../contexto-reservas';
import { useAsentado } from '../use-asentado';

class FalloParaHoy extends Error {
  constructor(readonly causa: ErrorSinReserva) {
    super(causa);
  }
}

const ESPERA_MS = 300;
/** Mientras se espera a que la limpien, la pantalla se entera sola. */
export const CADA_MS = 20_000;

/** Las libres para entregar ahora. Si una relectura falla, lo último leído sigue a la vista. */
export function useParaHoy(sedeId: string, estadia: Estadia, personas: number) {
  const servicio = useServicioReservas();
  const clave = `${estadia.entrada}/${estadia.salida}/${personas}`;
  const asentada = useAsentado({ estadia, personas }, clave, ESPERA_MS);
  const consulta = useQuery({
    queryKey: ['reservas', 'para-hoy', sedeId, clave],
    queryFn: async () => {
      const r = await servicio.habitacionesParaHoy(estadia, personas);
      if (!r.ok) throw new FalloParaHoy(r.error);
      return r.valor;
    },
    enabled: asentada !== null,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: CADA_MS,
    refetchOnWindowFocus: 'always',
  });
  const { error } = consulta;
  return {
    habitaciones: consulta.data ?? null,
    error: error instanceof FalloParaHoy ? error.causa : error ? ('inesperado' as const) : null,
    cargando: consulta.isFetching,
    releer: async () => {
      await consulta.refetch();
    },
  };
}
