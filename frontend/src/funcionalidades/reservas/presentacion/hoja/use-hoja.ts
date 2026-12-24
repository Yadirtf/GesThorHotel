import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import type { ErrorHoja, FirmaVista } from '../../dominio/hoja';
import { useServicioReservas } from '../contexto-reservas';

/** De cuál llegada es. Con otra versión de la reserva la hoja puede decir otra cosa: se vuelve a pedir. */
export interface CualHoja {
  readonly sedeId: string;
  readonly reservaId: string;
  readonly llegadaId: string;
  readonly version: number;
}

/** Cómo está la hoja de quien ya llegó. `quieta`: el huésped la está leyendo y no puede cambiarle bajo el dedo. */
export function useEstadoHoja(
  { sedeId, reservaId, llegadaId, version }: CualHoja,
  quieta: boolean,
) {
  const servicio = useServicioReservas();
  const consulta = useQuery({
    queryKey: ['reservas', 'hoja', sedeId, reservaId, llegadaId, version],
    queryFn: () => servicio.consultarHoja(reservaId),
    retry: false,
    // Lleva el nombre del huésped: no queda guardada al salir de la pantalla.
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: quieta ? false : 'always',
    refetchOnReconnect: !quieta,
  });
  const { data } = consulta;
  return {
    estado: data?.ok ? data.valor : null,
    error: data?.ok === false ? data.error : null,
    cargando: consulta.isFetching,
    /** Lo que quedó al volver a leer; null si no se pudo. */
    releer: async () => {
      const r = await consulta.refetch();
      return r.data?.ok ? r.data.valor : null;
    },
  };
}

/** La firma guardada, solo mientras se mira: no queda en la app, y al cambiar de pestaña se oculta. */
export function useVerFirma({ reservaId, llegadaId }: CualHoja) {
  const servicio = useServicioReservas();
  const [vista, setVista] = useState<FirmaVista | null>(null);
  const [error, setError] = useState<ErrorHoja | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  /** Cuántas veces se ocultó la pestaña: si fue después de pedirla, ya no se muestra al llegar. */
  const ocultadas = useRef(0);
  useEffect(() => {
    const ocultar = () => {
      if (document.visibilityState !== 'hidden') return;
      ocultadas.current += 1;
      setVista(null);
    };
    document.addEventListener('visibilitychange', ocultar);
    return () => {
      document.removeEventListener('visibilitychange', ocultar);
    };
  }, []);
  return {
    ...{ vista, error, abriendo },
    ver: async () => {
      const antes = ocultadas.current;
      setAbriendo(true);
      setError(null);
      const r = await servicio.verFirma(reservaId, llegadaId);
      setAbriendo(false);
      if (!r.ok) setError(r.error);
      else if (ocultadas.current === antes) setVista(r.valor);
    },
    ocultar: () => {
      setVista(null);
    },
  };
}
