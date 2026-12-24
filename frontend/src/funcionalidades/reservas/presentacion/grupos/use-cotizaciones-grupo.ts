import { useQueries, useQueryClient } from '@tanstack/react-query';

import type { Apartadas } from '../../dominio/apartadas';
import { soloLoApartado } from '../../dominio/confirmar-apartadas';
import type { Cotizacion, Estadia } from '../../dominio/reserva';
import { type Elecciones, PERSONAS_BASE, personasPorCotizar } from '../../dominio/lineas-grupo';
import { useServicioReservas } from '../contexto-reservas';
import { useAsentado } from '../use-asentado';
import { cotizarSinPerder, useCotizacion } from '../use-cotizacion';

const ESPERA_MS = 300;

/** Qué hay libre y cuánto vale con las personas de cada tipo: se pregunta una vez por cada número distinto. */
export function useCotizacionesGrupo(
  sedeId: string,
  estadia: Estadia | null,
  elecciones: Elecciones,
  /** Si se confirma algo apartado, solo se ofrece eso. */
  lote: Apartadas | null,
) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const base = useCotizacion(sedeId, estadia, PERSONAS_BASE);
  const ofrecer = (c: Cotizacion) => (lote ? soloLoApartado(c, lote) : c);
  const deBase = base.respuesta?.ok ? ofrecer(base.respuesta.valor) : null;
  const pedidas = personasPorCotizar(deBase, elecciones);
  const asentadas = useAsentado(pedidas, pedidas.join(), ESPERA_MS);
  const lista = deBase && estadia ? (asentadas ?? []) : [];
  const otras = useQueries({
    queries: lista.map((personas) => {
      const fechas = `${estadia?.entrada ?? ''}/${estadia?.salida ?? ''}`;
      const queryKey = ['reservas', 'cotizacion', sedeId, `${fechas}/${personas}`];
      return {
        queryKey,
        queryFn: () =>
          estadia
            ? cotizarSinPerder(consultas, queryKey, () => servicio.cotizar(estadia, personas, null))
            : null,
        staleTime: 0,
        gcTime: 0,
        refetchInterval: 60_000,
      };
    }),
  });
  const porPersonas = new Map<number, Cotizacion>(deBase ? [[PERSONAS_BASE, deBase]] : []);
  lista.forEach((personas, i) => {
    const r = otras[i]?.data;
    if (r?.ok) porPersonas.set(personas, ofrecer(r.valor));
  });
  const sinPrecio = new Set(lista.filter((_, i) => otras[i]?.data?.ok === false));
  return {
    base,
    porPersonas,
    /** Con cuántas personas no se pudo preguntar el precio. */
    sinPrecio,
    cargando: base.cargando || otras.some(({ isFetching }) => isFetching),
    reintentar: () => {
      base.reintentar();
      for (const { refetch } of otras) void refetch();
    },
  };
}
