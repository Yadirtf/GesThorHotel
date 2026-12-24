import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { Apartadas } from '../../dominio/apartadas';
import { soloLoApartado } from '../../dominio/confirmar-apartadas';
import type { Cotizacion, Estadia } from '../../dominio/reserva';
import { type Elecciones, PERSONAS_BASE, personasPorCotizar } from '../../dominio/lineas-grupo';
import { useServicioReservas } from '../contexto-reservas';
import { useAsentado } from '../use-asentado';
import { cotizarSinPerder, useCotizacion } from '../use-cotizacion';

const ESPERA_MS = 300;
const NINGUNA: ReadonlyMap<number, Cotizacion> = new Map();

/** Qué hay libre y cuánto vale con las personas de cada tipo: se pregunta una vez por cada número distinto. */
export function useCotizacionesGrupo(
  sedeId: string,
  estadia: Estadia | null,
  elecciones: Elecciones,
  /** Si se confirma algo apartado, solo se ofrece eso. */
  lote: Apartadas | null,
  /** La que responde: puede tener convenio. */
  companiaId: string | null,
) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const base = useCotizacion(sedeId, estadia, PERSONAS_BASE, companiaId);
  const ofrecer = (c: Cotizacion) => (lote ? soloLoApartado(c, lote) : c);
  const deBase = base.respuesta?.ok ? ofrecer(base.respuesta.valor) : null;
  const fechas = `${estadia?.entrada ?? ''}/${estadia?.salida ?? ''}`;
  const pedidas = personasPorCotizar(deBase, elecciones);
  const asentadas = useAsentado(pedidas, pedidas.join(), ESPERA_MS);
  const lista = deBase && estadia ? (asentadas ?? []) : [];
  const otras = useQueries({
    queries: lista.map((personas) => {
      const deQuien = companiaId ? `/${companiaId}` : '';
      const queryKey = ['reservas', 'cotizacion', sedeId, `${fechas}/${personas}${deQuien}`];
      return {
        queryKey,
        queryFn: () =>
          estadia
            ? cotizarSinPerder(consultas, queryKey, () =>
                servicio.cotizar(estadia, personas, companiaId),
              )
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
  const completa = deBase !== null && pedidas.every((n) => porPersonas.has(n));
  const vistas = useLasQueSeVeian(
    completa ? `${fechas}/${companiaId ?? ''}/${pedidas.join()}` : null,
    fechas,
    porPersonas,
  );
  return {
    base,
    /** Con lo de la empresa anterior mientras llega lo de la nueva: las habitaciones son las mismas. */
    porPersonas: new Map([...vistas, ...porPersonas]),
    /** Aún no se sabe si la empresa que responde tiene convenio. */
    buscandoConvenio: deBase === null && vistas.size > 0,
    /** Con cuántas personas no se pudo preguntar el precio. */
    sinPrecio,
    cargando: base.cargando || otras.some(({ isFetching }) => isFetching),
    reintentar: () => {
      base.reintentar();
      for (const { refetch } of otras) void refetch();
    },
  };
}

/** Al cambiar de empresa se vuelve a preguntar todo: mientras tanto sigue a la vista lo de esas mismas fechas. */
function useLasQueSeVeian(
  /** null: aún falta algún precio. */
  completa: string | null,
  fechas: string,
  porPersonas: ReadonlyMap<number, Cotizacion>,
): ReadonlyMap<number, Cotizacion> {
  const [vistas, setVistas] = useState({ clave: '', fechas: '', porPersonas });
  if (completa !== null && completa !== vistas.clave) {
    setVistas({ clave: completa, fechas, porPersonas });
  }
  return vistas.fechas === fechas ? vistas.porPersonas : NINGUNA;
}
