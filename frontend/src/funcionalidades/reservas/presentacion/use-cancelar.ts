import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { Cancelacion } from '../dominio/cancelacion';
import {
  alCerrar,
  alEnviar,
  alFallar,
  type EnvioCancelar,
  envioDe,
  type Pregunta,
  sinEnvio,
} from '../dominio/envio-cancelar';
import type { Reserva } from '../dominio/reserva';
import { useServicioReservas } from './contexto-reservas';
import { useAnotarReserva } from './use-reservas';

/** La pregunta abierta, lo que se ha mandado y cómo terminó. */
export function useCancelar(sedeId: string) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const anotar = useAnotarReserva(sedeId);
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const [envios, setEnvios] = useState<readonly EnvioCancelar[]>([]);
  const [hecha, setHecha] = useState<Reserva | null>(null);
  const abierta = pregunta?.reserva.reservaId ?? '';

  const enviar = async (que: Pregunta, { motivo, penalidad }: Cancelacion) => {
    const { reservaId } = que.reserva;
    setEnvios((previos) => alEnviar(previos, que));
    const r = await servicio.cancelar({ reservaId, motivo, penalidadVista: penalidad });
    if (r.ok) {
      anotar(r.valor);
      setEnvios((previos) => sinEnvio(previos, reservaId));
      setPregunta((previa) => (previa?.reserva.reservaId === reservaId ? null : previa));
      setHecha(r.valor);
      return;
    }
    if (r.error === 'cobro-cambio') {
      void consultas.invalidateQueries({ queryKey: claveCosto(sedeId, reservaId) });
    }
    setEnvios((previos) => alFallar(previos, reservaId, r.error));
  };

  const actualizar = async () => {
    setHecha(null);
    const queryKey = ['reservas'];
    await consultas.invalidateQueries({ queryKey });
    const vistas = consultas.getQueryCache().findAll({ queryKey, type: 'active' });
    // Si no se pudo volver a mirar, la duda sigue: es la única señal de que esa reserva hay que revisarla.
    if (vistas.some(({ state }) => state.status === 'error')) return;
    setEnvios((previos) => previos.filter(({ error }) => error === null));
  };

  return {
    pregunta,
    envio: envioDe(envios, abierta),
    /** Las que siguen sin un sí y ya no tienen su pregunta abierta. */
    porRevisar: sinEnvio(envios, abierta),
    hecha,
    abrir: (nueva: Pregunta) => {
      setHecha(null);
      setEnvios((previos) => alCerrar(previos, nueva.reserva.reservaId));
      setPregunta(nueva);
    },
    cerrar: () => {
      setEnvios((previos) => alCerrar(previos, abierta));
      setPregunta(null);
    },
    enviar: (cancelacion: Cancelacion) => {
      if (pregunta) void enviar(pregunta, cancelacion);
    },
    olvidarHecha: () => {
      setHecha(null);
    },
    /** Ya se leyó cómo quedó: deja de estar en duda. Las demás, no. */
    resuelta: (reservaId: string) => {
      setEnvios((previos) => sinEnvio(previos, reservaId));
    },
    actualizar: (): void => {
      void actualizar();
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
