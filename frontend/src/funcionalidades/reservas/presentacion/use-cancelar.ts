import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import {
  type Accion,
  type Cancelacion,
  type ErrorCancelar,
  esIncierto,
} from '../dominio/cancelacion';
import type { Reserva } from '../dominio/reserva';
import { useServicioReservas } from './contexto-reservas';
import { useAnotarReserva } from './use-reservas';

export interface Pregunta {
  readonly reserva: Reserva;
  readonly accion: Accion;
}

/** Lo que se cuenta sobre la lista cuando la pregunta ya se cerró. */
export type Desenlace =
  | { readonly fase: 'quedo'; readonly reserva: Reserva }
  | (Pregunta & { readonly fase: 'incierta' })
  | (Pregunta & { readonly fase: 'no-quedo'; readonly error: ErrorCancelar });

interface Envio {
  readonly reservaId: string;
  /** null: esperando la respuesta. */
  readonly error: ErrorCancelar | null;
}

/** La pregunta abierta, el envío y cómo terminó. Cerrar la pregunta no detiene lo que ya se mandó. */
export function useCancelar(sedeId: string) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const anotar = useAnotarReserva(sedeId);
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const [envio, setEnvio] = useState<Envio | null>(null);
  const [desenlace, setDesenlace] = useState<Desenlace | null>(null);

  const enviar = async ({ motivo, penalidad }: Cancelacion) => {
    if (!pregunta) return;
    const { reservaId } = pregunta.reserva;
    const esta = (id: string | undefined) => id === reservaId;
    setEnvio({ reservaId, error: null });
    const r = await servicio.cancelar({ reservaId, motivo, penalidadVista: penalidad });
    if (r.ok) {
      anotar(r.valor);
      setPregunta((previa) => (esta(previa?.reserva.reservaId) ? null : previa));
      setEnvio((previo) => (esta(previo?.reservaId) ? null : previo));
      setDesenlace({ fase: 'quedo', reserva: r.valor });
      return;
    }
    const { error } = r;
    if (error === 'cobro-cambio') {
      void consultas.invalidateQueries({ queryKey: claveCosto(sedeId, reservaId) });
    }
    setEnvio((previo) => (esta(previo?.reservaId) ? { reservaId, error } : previo));
    // Si ya se había cerrado, el aviso de la lista deja de decir «no sabemos».
    setDesenlace((previo) =>
      previo?.fase === 'incierta' && esta(previo.reserva.reservaId) && !esIncierto(error)
        ? { ...pregunta, fase: 'no-quedo', error }
        : previo,
    );
  };

  return {
    pregunta,
    envio: envio && envio.reservaId === pregunta?.reserva.reservaId ? envio : null,
    desenlace,
    abrir: (nueva: Pregunta) => {
      setDesenlace(null);
      setEnvio((previo) => (previo?.error ? null : previo));
      setPregunta(nueva);
    },
    cerrar: () => {
      const propio = envio?.reservaId === pregunta?.reserva.reservaId ? envio : null;
      setPregunta(null);
      if (!pregunta || !propio) return;
      if (propio.error === null || esIncierto(propio.error)) {
        setDesenlace({ ...pregunta, fase: 'incierta' });
      }
    },
    enviar: (cancelacion: Cancelacion) => void enviar(cancelacion),
    actualizar: () => {
      setDesenlace(null);
      void consultas.invalidateQueries({ queryKey: ['reservas'] });
    },
  };
}

const claveCosto = (sedeId: string, reservaId: string) => ['reservas', 'costo', sedeId, reservaId];

/** Se pregunta al abrir y solo cambia si se vuelve a pedir: lo que se ve es lo que se le dijo al huésped. */
export function useCostoDeCancelar(sedeId: string, reservaId: string) {
  const servicio = useServicioReservas();
  const consulta = useQuery({
    queryKey: claveCosto(sedeId, reservaId),
    queryFn: () => servicio.costoDeCancelar(reservaId),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return {
    respuesta: consulta.isFetching ? null : (consulta.data ?? null),
    reintentar: () => void consulta.refetch(),
  };
}
