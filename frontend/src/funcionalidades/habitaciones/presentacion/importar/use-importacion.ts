import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { ErrorImportacion, Importacion } from '../../dominio/importacion';
import { useCasosInventario } from '../contexto-inventario';
import { useRefrescarInventario } from '../use-inventario';

const AL_COMIENZO_MS = 2_500;
const DESPUES_MS = 10_000;
/** Casi todas terminan antes; de ahí en adelante no hace falta preguntar tan seguido. */
const LECTURAS_SEGUIDAS = 12;

interface Lectura {
  /** Lo último que se supo; null si todavía nada (o si en la sede no hay ninguna). */
  readonly importacion: Importacion | null;
  readonly error: ErrorImportacion['tipo'] | null;
}

/** Cómo va una lista enviada, preguntando hasta que termine. Sin `importacionId`, la última de la sede. */
export function useImportacion(sedeId: string, importacionId: string | null) {
  const { importacion: casos } = useCasosInventario();
  const consultas = useQueryClient();
  const refrescarInventario = useRefrescarInventario(sedeId);
  const queryKey = ['importacion', sedeId, importacionId ?? 'ultima'];
  const consulta = useQuery({
    queryKey,
    queryFn: async (): Promise<Lectura> => {
      const r = await (importacionId ? casos.consultar(importacionId) : casos.ultima());
      if (r.ok) return { importacion: r.valor, error: null };
      const previa = consultas.getQueryData<Lectura>(queryKey);
      return { importacion: previa?.importacion ?? null, error: r.error.tipo };
    },
    staleTime: 0,
    retry: false,
    refetchOnMount: 'always',
    refetchInterval: ({ state }) => {
      const sigue = state.data?.importacion?.estado === 'pendiente' || seCayo(state.data?.error);
      if (!sigue) return false;
      return state.dataUpdateCount < LECTURAS_SEGUIDAS ? AL_COMIENZO_MS : DESPUES_MS;
    },
  });
  // Las habitaciones ya están: las demás pantallas deben verlas.
  const lista = consulta.data?.importacion?.estado === 'lista';
  useEffect(() => {
    if (lista) void refrescarInventario();
  }, [lista, refrescarInventario]);
  return consulta;
}

const seCayo = (error: Lectura['error'] | undefined): boolean =>
  error === 'sin-conexion' || error === 'inesperado';
