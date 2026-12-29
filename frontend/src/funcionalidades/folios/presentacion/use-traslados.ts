import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import type { Folio } from '../dominio/folio';
import { cuadra, type Traslados } from '../dominio/traslado';
import { useServicioFolios } from './contexto-folios';
import type { Cuenta } from './use-cuenta';

const CADA_MS = 30_000;

/** Lo que de esta cuenta debe una empresa. `ve`: con PIN no se pregunta. */
export function useTraslados(sedeId: string, reservaId: string, cuenta: Cuenta, ve: boolean) {
  const servicio = useServicioFolios();
  const consultas = useQueryClient();
  const { anotar: anotarCuenta, refrescar: refrescarCuenta } = cuenta;
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['traslados', sedeId, reservaId],
    queryFn: async (): Promise<{ traslados: Traslados; leidoEn: number }> => {
      // La hora de antes de preguntar: lo que se mande entretanto puede no estar en la respuesta.
      const leidoEn = Date.now();
      const r = await servicio.verTraslados(reservaId);
      // Como excepción para que, si falla al volver a leer, lo último siga a la vista.
      if (!r.ok) throw new Error(r.error);
      return { traslados: r.valor, leidoEn };
    },
    enabled: ve,
    retry: false,
    ...{ staleTime: 0, gcTime: 0 },
    ...{ refetchOnMount: 'always', refetchOnWindowFocus: 'always' },
    refetchInterval: cuenta.enPausa ? false : CADA_MS,
  });
  const releer = useCallback(
    () => consultas.invalidateQueries({ queryKey: ['traslados', sedeId, reservaId] }),
    [consultas, sedeId, reservaId],
  );
  const leido = ve ? (data?.traslados ?? null) : null;
  const { folio, leidoEn: cuentaLeidaEn = 0 } = cuenta.lectura ?? {};
  const alDia = leido !== null && folio != null && cuadra(leido, folio.trasladado);
  // Otra persona la pasó o lo deshizo: no se espera al siguiente turno.
  const atrasado = leido !== null && !alDia;
  useEffect(() => {
    if (atrasado) void releer();
  }, [atrasado, cuentaLeidaEn, releer]);
  return {
    clave: cuenta.clave,
    /** null: no se sabe, o quien mira no lo ve. */
    leido,
    /** Coincide con la cuenta. Si no, se ve pero no se usa. */
    alDia,
    leidoEn: Math.min(data?.leidoEn ?? 0, cuentaLeidaEn),
    fallo: ve && !alDia && error !== null,
    cargando: isFetching,
    reintentar: () => void refetch(),
    refrescar: () => Promise.all([refrescarCuenta(), releer()]),
    /** Lo que se pasó se vuelve a leer, porque deja de coincidir. */
    anotar: (nuevo: Folio) => anotarCuenta(nuevo),
  };
}
export type LoDeLaEmpresa = ReturnType<typeof useTraslados>;
