import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import {
  type CambioHecho,
  type CotizacionDeCambio,
  type ErrorCambio,
  esDudoso,
  type Lugar,
  type PedidoDeCambio,
  type ReservaPorCambiar,
} from '../dominio/cambio';
import { useServicioReservas } from './contexto-reservas';
import { useAsentado } from './use-asentado';

/** Manda un cambio y dice cómo va. */
function useMandar(sedeId: string, alCambiar: () => void) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<ErrorCambio | null>(null);
  // Un intento anterior quedó sin respuesta: un rechazo posterior sin mirar la reserva no lo aclara.
  const dudoso = useRef(false);
  return {
    ...{ enviando, error },
    quedoEnDuda: () => dudoso.current,
    olvidarError: () => {
      setError(null);
    },
    empezar: () => {
      dudoso.current = false;
      setError(null);
    },
    mandar: async (pedido: PedidoDeCambio) => {
      setEnviando(true);
      setError(null);
      const r = await servicio.cambiar(pedido);
      setEnviando(false);
      alCambiar();
      void consultas.invalidateQueries({ queryKey: ['reservas', 'ultimas', sedeId] });
      if (r.ok) return r.valor;
      if (r.error === 'precio-cambio') {
        void consultas.invalidateQueries({ queryKey: ['reservas', 'cambio', sedeId] });
      }
      const antesDudoso = dudoso.current;
      const sinAclarar = antesDudoso && r.error === 'muy-seguido';
      dudoso.current = sinAclarar || esDudoso(r.error);
      if (sinAclarar) setError('inesperado');
      else setError(antesDudoso && r.error === 'cambio-entretanto' ? 'quiza-cambio-tuyo' : r.error);
      return null;
    },
  };
}

/** La reserva que se está cambiando, lo que se mandó y cómo quedó (#85). */
export function useCambiar(sedeId: string, alCambiar: () => void) {
  const { mandar, empezar, quedoEnDuda, ...envio } = useMandar(sedeId, alCambiar);
  const [abierta, setAbierta] = useState<ReservaPorCambiar | null>(null);
  const [hecho, setHecho] = useState<CambioHecho | null>(null);
  const [enDuda, setEnDuda] = useState<ReservaPorCambiar | null>(null);
  return {
    ...{ ...envio, abierta, hecho },
    /** Se cerró sin saber si lo que se mandó quedó. */
    enDuda,
    abrir: (reserva: ReservaPorCambiar) => {
      empezar();
      setHecho(null);
      setEnDuda(null);
      setAbierta(reserva);
    },
    cerrar: () => {
      if (quedoEnDuda()) setEnDuda(abierta);
      setAbierta(null);
      empezar();
    },
    guardar: async (
      lugar: Lugar,
      habitacion: string,
      { total, totalAntes }: CotizacionDeCambio,
    ) => {
      if (!abierta) return;
      const { reservaId, version } = abierta;
      const totalVisto = total.esIgualA(totalAntes) ? null : total;
      const quedo = await mandar({ reservaId, lugar, versionVista: version, totalVisto });
      if (!quedo) return;
      setAbierta(null);
      setHecho({ antes: abierta, lugar, habitacion, total: quedo.total, deshecho: false });
    },
    deshacer: async () => {
      if (!hecho) return;
      const { antes } = hecho;
      const { reservaId, lugar, habitacion, version } = antes;
      const pedido = { reservaId, lugar, versionVista: version + 1, totalVisto: null };
      const quedo = await mandar(pedido);
      if (quedo) setHecho({ antes, lugar, habitacion, total: quedo.total, deshecho: true });
    },
  };
}

const ESPERA_MS = 300;

/** Cómo quedaría. Al cambiar algo no queda a la vista ningún total de lo anterior. */
export function useCotizacionDeCambio(sedeId: string, reservaId: string, lugar: Lugar | null) {
  const servicio = useServicioReservas();
  const clave = lugar ? `${lugar.habitacionId}/${lugar.entrada}/${lugar.salida}` : '';
  const asentado = useAsentado(lugar, clave, ESPERA_MS);
  const consulta = useQuery({
    queryKey: ['reservas', 'cambio', sedeId, reservaId, clave],
    queryFn: () => (asentado ? servicio.cotizarCambio(reservaId, asentado) : null),
    enabled: asentado !== null,
    // Se pregunta al elegir y solo cambia si se vuelve a pedir: lo que se ve es lo que se le dijo al huésped.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return {
    respuesta: asentado && !consulta.isFetching ? (consulta.data ?? null) : null,
    reintentar: () => void consulta.refetch(),
  };
}
