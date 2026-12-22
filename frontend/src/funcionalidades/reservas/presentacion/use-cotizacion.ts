import type { Resultado } from '@gesthor/dominio';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { Cotizacion, ErrorReservas, Estadia } from '../dominio/reserva';
import { useServicioReservas } from './contexto-reservas';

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
