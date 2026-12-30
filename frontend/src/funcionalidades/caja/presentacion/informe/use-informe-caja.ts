import {
  type InfiniteData,
  useInfiniteQuery,
  useIsFetching,
  useQueryClient,
} from '@tanstack/react-query';

import { FalloInforme, OPCIONES_INFORME, useInforme } from '@/funcionalidades/informes';

import type { DiasDeCaja } from '../../aplicacion/puertos/servicio-informe-caja';
import type { PaginaCajas } from '../../dominio/informe';
import { useServicioCaja } from '../contexto-caja';

/** Con las de los informes y no con las de la caja: abrir o cerrar una no debe volver a calcularlos. */
const claveDe = (sedeId: string) => ['informes', sedeId, 'caja'] as const;

export function useResumenCaja(sedeId: string, dias: DiasDeCaja) {
  const { informe } = useServicioCaja();
  return useInforme([sedeId, 'caja', 'resumen', dias.desde, dias.hasta], () =>
    informe.resumen(dias),
  );
}

export function useCajasDelInforme(sedeId: string, dias: DiasDeCaja) {
  const { informe } = useServicioCaja();
  return useInfiniteQuery({
    queryKey: [...claveDe(sedeId), 'turnos', dias.desde, dias.hasta],
    queryFn: async ({ pageParam, signal }) => {
      // Quien se fue o cambió de sede no sigue leyendo las demás páginas: vendrían de la otra.
      signal.throwIfAborted();
      const r = await informe.cajas(dias, pageParam);
      if (!r.ok) throw new FalloInforme(r.error);
      return r.valor;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ siguiente }) => siguiente ?? undefined,
    ...OPCIONES_INFORME,
  });
}

export function useDetalleCaja(sedeId: string, turnoId: string) {
  const { informe } = useServicioCaja();
  return useInforme([sedeId, 'caja', 'turno', turnoId], () => informe.caja(turnoId));
}

/** Las cifras y la lista a la vez: una más nueva que la otra no cuadraría. */
export function useActualizarInformeCaja(sedeId: string) {
  const consultas = useQueryClient();
  const cargando = useIsFetching({ queryKey: claveDe(sedeId) }) > 0;
  const actualizar = () => {
    // Solo la primera página: releerlas todas gastaría un informe por cada una.
    consultas.setQueriesData<InfiniteData<PaginaCajas>>(
      { queryKey: [...claveDe(sedeId), 'turnos'] },
      (antes) =>
        antes && { pages: antes.pages.slice(0, 1), pageParams: antes.pageParams.slice(0, 1) },
    );
    void consultas.invalidateQueries({ queryKey: claveDe(sedeId) });
  };
  return { cargando, actualizar };
}
