import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { usePausaSinUso } from '@/compartido/ui/use-pausa-sin-uso';
import { useEnVivo } from '@/funcionalidades/en-vivo';

import type { ErrorVer, Folio } from '../dominio/folio';
import { useServicioFolios } from './contexto-folios';

const PAUSA_MS = 30 * 60_000;
/** Un pago o un consumo de otro equipo no avisa en vivo: se pregunta seguido. */
const CADA_MS = 30_000;

export interface LecturaCuenta {
  /** La última que se pudo leer; null si aún no hay ninguna. */
  readonly folio: Folio | null;
  readonly leidoEn: number;
  readonly error: ErrorVer | null;
}

/** La cuenta de una reserva, que se vuelve a leer sola. Si falla, la última sigue a la vista con su hora. */
export function useCuenta(sedeId: string, reservaId: string) {
  const servicio = useServicioFolios();
  const consultas = useQueryClient();
  const ultima = useRef<LecturaCuenta | null>(null);
  const refrescar = useCallback(
    () => consultas.invalidateQueries({ queryKey: ['cuenta', sedeId, reservaId] }),
    [consultas, sedeId, reservaId],
  );
  const enPausa = usePausaSinUso(PAUSA_MS, refrescar);
  // Mover o cancelar la reserva cambia lo que se cobra.
  useEnVivo('calendario', sedeId, !enPausa, refrescar);
  const { data, isFetching } = useQuery({
    queryKey: ['cuenta', sedeId, reservaId],
    queryFn: async (): Promise<LecturaCuenta> => {
      // La hora de antes de preguntar: lo que se mande entretanto puede no estar en la respuesta.
      const leidoEn = Date.now();
      const r = await servicio.ver(reservaId);
      if (r.ok) {
        ultima.current = { folio: r.valor, leidoEn, error: null };
        return ultima.current;
      }
      if (r.error === 'sin-permiso' || r.error === 'no-encontrada') ultima.current = null;
      return {
        folio: ultima.current?.folio ?? null,
        leidoEn: ultima.current?.leidoEn ?? 0,
        error: r.error,
      };
    },
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: enPausa ? false : CADA_MS,
  });
  /** La respuesta de lo que se acaba de anotar: no hace falta volver a preguntar. */
  const anotar = useCallback(
    async (folio: Folio) => {
      const queryKey = ['cuenta', sedeId, reservaId];
      // Una lectura que salió antes traería la cuenta sin lo recién anotado.
      await consultas.cancelQueries({ queryKey });
      ultima.current = { folio, leidoEn: Date.now(), error: null };
      consultas.setQueryData<LecturaCuenta>(queryKey, ultima.current);
    },
    [consultas, sedeId, reservaId],
  );
  return {
    clave: `cuenta/${sedeId}/${reservaId}`,
    lectura: data,
    cargando: isFetching,
    enPausa,
    refrescar,
    anotar,
  };
}
export type Cuenta = ReturnType<typeof useCuenta>;
