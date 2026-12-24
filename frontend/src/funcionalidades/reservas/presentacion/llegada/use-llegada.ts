import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import {
  type ErrorLlegada,
  type MotivoDeDeshacer,
  noAclara,
  type PedidoDeLlegada,
  quedoEnDuda,
  type RespuestaLlegada,
} from '../../dominio/llegada';
import type { Reserva } from '../../dominio/reserva';
import { useServicioReservas } from '../contexto-reservas';
import { useAnotarReserva } from '../use-reservas';

class FalloAlPreparar extends Error {
  constructor(readonly causa: ErrorLlegada) {
    super(causa);
  }
}

/** Mientras se espera a que la limpien, la pantalla se entera sola. */
const CADA_MS = 20_000;

/** Lo que se mira antes de entregar la llave. Si una relectura falla, lo último leído sigue a la vista. `quieta`: el huésped está firmando. */
export function usePreparacion(sedeId: string, reservaId: string, quieta: boolean) {
  const servicio = useServicioReservas();
  const consulta = useQuery({
    queryKey: ['reservas', 'llegada', sedeId, reservaId],
    queryFn: async () => {
      const r = await servicio.prepararLlegada(reservaId);
      if (!r.ok) throw new FalloAlPreparar(r.error);
      return r.valor;
    },
    retry: false,
    // Lleva el nombre del huésped: no queda guardada al salir de la pantalla.
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: quieta ? false : 'always',
    refetchOnReconnect: !quieta,
    refetchInterval: ({ state }) => (state.data?.reserva.llegada ? false : CADA_MS),
  });
  const { error } = consulta;
  return {
    preparacion: consulta.data ?? null,
    leidaEn: consulta.dataUpdatedAt,
    error: error instanceof FalloAlPreparar ? error.causa : error ? 'inesperado' : null,
    cargando: consulta.isFetching,
    releer: async () => {
      await consulta.refetch();
    },
  };
}

interface Fallo {
  readonly que: 'registrar' | 'deshacer';
  readonly error: ErrorLlegada;
}

/** Hacer el check-in, agregar al huésped que faltaba o deshacerlo; y cómo quedó lo último. */
export function useCheckIn(sedeId: string, reservaId: string, releer: () => Promise<void>) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const anotar = useAnotarReserva(sedeId);
  /** El mismo en cada intento de este check-in. */
  const [llegadaId, setLlegadaId] = useState(() => crypto.randomUUID());
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [hecho, setHecho] = useState<Fallo['que'] | null>(null);

  const mandar = async (que: Fallo['que'], pedir: () => RespuestaLlegada<Reserva>) => {
    setEnviando(true);
    setHecho(null);
    const r = await pedir();
    // Primero se vuelve a leer: lo que se cuenta es lo que ya está a la vista.
    await releer();
    void consultas.invalidateQueries({ queryKey: ['calendario', sedeId] });
    setEnviando(false);
    if (r.ok) {
      anotar(r.valor);
      setFallo(null);
      setHecho(que);
      return true;
    }
    const { error } = r;
    setFallo((previo) =>
      previo && quedoEnDuda(previo.error) && noAclara(error)
        ? { que, error: 'inesperado' }
        : { que, error },
    );
    if (error === 'deshecha') setLlegadaId(crypto.randomUUID());
    return false;
  };

  return {
    ...{ llegadaId, enviando, fallo, hecho },
    registrar: (pedido: Omit<PedidoDeLlegada, 'reservaId' | 'llegadaId'>) =>
      mandar('registrar', () => servicio.registrarLlegada({ ...pedido, reservaId, llegadaId })),
    /** Quién se aloja, si al llegar no se dijo. */
    completar: (deCual: string, huespedId: string, versionVista: number) =>
      mandar('registrar', () =>
        servicio.registrarLlegada({
          ...{ reservaId, llegadaId: deCual, huespedId, versionVista },
          yaEstaba: false,
        }),
      ),
    deshacer: async (deCual: string, motivo: MotivoDeDeshacer) => {
      const quedo = await mandar('deshacer', () =>
        servicio.deshacerLlegada({ reservaId, llegadaId: deCual, motivo }),
      );
      if (quedo) setLlegadaId(crypto.randomUUID());
      return quedo;
    },
    olvidar: () => {
      setFallo(null);
      setHecho(null);
    },
  };
}
export type CheckIn = ReturnType<typeof useCheckIn>;
