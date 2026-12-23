import { useQuery, useQueryClient } from '@tanstack/react-query';

import { entraEnElReparto, seReparte, yaSeRepartio } from '../dominio/reparto';
import { useCasosLimpieza } from './contexto-limpieza';

/** Cuelga de la llave del tablero: lo que lo refresca también refresca quién limpia. */
const llave = (sedeId: string) => ['limpieza', sedeId, 'reparto'] as const;

/** Quién limpia cada habitación, para el tablero. Si no se puede leer, el tablero sigue sin nombres. */
export function useQuienLimpia(sedeId: string, activo: boolean) {
  const { consultarReparto } = useCasosLimpieza();
  const { data } = useQuery({
    queryKey: llave(sedeId),
    queryFn: consultarReparto,
    enabled: activo,
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    retry: false,
  });
  // Lo ya leído sigue en caché: sin el permiso tampoco se muestra.
  const reparto = activo && data?.ok ? data.valor : null;
  const repartido = reparto !== null && yaSeRepartio(reparto);
  const nombres = new Map(reparto?.personas.map((p) => [p.miembroId, p.nombre]));
  const porId = new Map(reparto?.habitaciones.map((h) => [h.habitacionId, h]));
  return {
    sePuede: reparto !== null && seReparte(reparto),
    repartido,
    quienLimpia: (habitacionId: string): string | undefined => {
      const habitacion = porId.get(habitacionId);
      if (!repartido || !habitacion || !entraEnElReparto(habitacion)) return undefined;
      const { asignadaA } = habitacion;
      return (asignadaA === null ? undefined : nombres.get(asignadaA)) ?? 'Sin asignar';
    },
  };
}

/** El reparto para cambiarlo: se lee al abrir y no se mueve mientras se decide. Si otra persona guardó, la API lo dice. */
export function useRepartoFijo(sedeId: string) {
  const { consultarReparto } = useCasosLimpieza();
  const consultas = useQueryClient();
  const { data, isFetching, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['reparto-abierto', sedeId],
    queryFn: consultarReparto,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  return {
    respuesta: data,
    /** Cambia con cada lectura: lo decidido sobre la anterior se descarta. */
    version: dataUpdatedAt,
    cargando: isFetching,
    releer: () => refetch(),
    alGuardar: () => consultas.invalidateQueries({ queryKey: ['limpieza', sedeId] }),
  };
}
