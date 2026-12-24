import type { Resultado } from '@gesthor/dominio';
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Cotizacion, ErrorReservas, Estadia } from '../dominio/reserva';
import { useServicioReservas } from './contexto-reservas';
import { useAsentado } from './use-asentado';

const ESPERA_MS = 300;

type Respuesta = Resultado<Cotizacion, ErrorReservas>;

/** Un corte al volver a preguntar no quita lo que ya se está diciendo: al crearla, la API revisa el precio. */
export async function cotizarSinPerder(
  consultas: QueryClient,
  queryKey: readonly unknown[],
  preguntar: () => Promise<Respuesta>,
): Promise<Respuesta> {
  const r = await preguntar();
  const previa = consultas.getQueryData<Respuesta | null>(queryKey);
  return !r.ok && previa?.ok ? previa : r;
}

/** Qué se puede ofrecer. Al cambiar algo no queda a la vista ningún precio de lo anterior. */
export function useCotizacion(
  sedeId: string,
  estadia: Estadia | null,
  personas: number,
  companiaId: string | null = null,
) {
  const servicio = useServicioReservas();
  const clave = `${estadia?.entrada ?? ''}/${estadia?.salida ?? ''}/${personas}${companiaId ? `/${companiaId}` : ''}`;
  const asentada = useAsentado({ estadia, personas }, clave, ESPERA_MS);
  const lista = asentada?.estadia ? { estadia: asentada.estadia, personas } : null;
  const consultas = useQueryClient();
  const queryKey = ['reservas', 'cotizacion', sedeId, clave];
  const consulta = useQuery({
    queryKey,
    queryFn: () =>
      lista
        ? cotizarSinPerder(consultas, queryKey, () =>
            servicio.cotizar(lista.estadia, lista.personas, companiaId),
          )
        : null,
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
