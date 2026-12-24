import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';

import { claveDeReservas } from '@/funcionalidades/reservas';

import type { ErrorVer } from '../dominio/folio';
import type { ListaDeSinAnticipo } from '../dominio/garantia';
import { useServicioFolios } from './contexto-folios';

interface Lectura {
  /** La última que se pudo leer; null si aún no hay ninguna. */
  readonly lista: ListaDeSinAnticipo | null;
  readonly error: ErrorVer | null;
}
const SIN_LEER: Lectura = { lista: null, error: null };

/**
 * A quién le falta el anticipo. Se vuelve a leer sola al vender, mover o cancelar. Si falla, sigue a la vista la última: que se
 * fueran las marcas parecería que ya pagaron.
 */
export function useSinAnticipo(sedeId: string, puede: boolean) {
  const servicio = useServicioFolios();
  const ultima = useRef<ListaDeSinAnticipo | null>(null);
  const { data, isFetching, refetch } = useQuery({
    queryKey: [...claveDeReservas(sedeId), 'sin-anticipo'],
    queryFn: async (): Promise<Lectura> => {
      const r = await servicio.sinAnticipo();
      if (r.ok) ultima.current = r.valor;
      else if (r.error === 'sin-permiso') ultima.current = null;
      return { lista: ultima.current, error: r.ok ? null : r.error };
    },
    enabled: puede,
    retry: false,
    // Lleva nombres de huéspedes: no queda guardada al salir de la pantalla.
    gcTime: 0,
    refetchOnMount: 'always',
  });
  return {
    ...((puede && data) || SIN_LEER),
    cargando: isFetching,
    reintentar: () => void refetch(),
  };
}
export type ConsultaSinAnticipo = ReturnType<typeof useSinAnticipo>;
