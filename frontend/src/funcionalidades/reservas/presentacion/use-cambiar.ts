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
function useMandar(sedeId: string, alCambiar: () => Promise<void>) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<ErrorCambio | null>(null);
  // Un intento anterior quedó sin respuesta: un rechazo posterior sin mirar la reserva no lo aclara.
  const dudoso = useRef(false);
  const releido = useRef<Promise<void>>(Promise.resolve());
  return {
    ...{ enviando, error },
    quedoEnDuda: () => dudoso.current,
    /** Cuando lo que se ve ya es lo de después del último cambio. */
    alReleer: () => releido.current,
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
      releido.current = alCambiar();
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

/** Lo que hay en pantalla: la pregunta abierta o cómo quedó lo último. */
function useALaVista(empezar: () => void) {
  const [abierta, setAbierta] = useState<ReservaPorCambiar | null>(null);
  const [hecho, setHecho] = useState<CambioHecho | null>(null);
  const [enDuda, setEnDuda] = useState<ReservaPorCambiar | null>(null);
  const [propuesto, setPropuesto] = useState<Lugar | null>(null);
  const preparar = (lugar: Lugar | null) => {
    empezar();
    setHecho(null);
    setEnDuda(null);
    setPropuesto(lugar);
  };
  return { abierta, hecho, enDuda, propuesto, setAbierta, setHecho, setEnDuda, preparar };
}

/** La reserva que se está cambiando, lo que se mandó y cómo quedó (#85). */
export function useCambiar(sedeId: string, alCambiar: () => Promise<void>) {
  const { mandar, empezar, quedoEnDuda, alReleer, ...envio } = useMandar(sedeId, alCambiar);
  const { setAbierta, setHecho, setEnDuda, preparar, ...aLaVista } = useALaVista(empezar);
  const { abierta, hecho, enDuda, propuesto } = aLaVista;
  return {
    ...{ ...envio, abierta, hecho },
    /** Lo que ya se eligió al arrastrarla; null: se elige en la pregunta. */
    propuesto,
    /** Se cerró sin saber si lo que se mandó quedó. */
    enDuda,
    abrir: (reserva: ReservaPorCambiar, lugar: Lugar | null = null) => {
      preparar(lugar);
      setAbierta(reserva);
    },
    cerrar: () => {
      if (quedoEnDuda()) setEnDuda(abierta);
      setAbierta(null);
      empezar();
    },
    /** Sin preguntar: solo cambia de habitación y el total es el mismo. Si no se puede, se abre la pregunta. */
    pasar: async (reserva: ReservaPorCambiar, lugar: Lugar, habitacion: string) => {
      preparar(lugar);
      const { reservaId, version } = reserva;
      const quedo = await mandar({ reservaId, lugar, versionVista: version, totalVisto: null });
      if (!quedo) {
        setAbierta(reserva);
        return;
      }
      const { total } = quedo;
      setHecho({ antes: reserva, lugar, habitacion, total, deshecho: false, arrastrada: true });
      await alReleer();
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
      const hecho = { antes: abierta, lugar, habitacion, total: quedo.total };
      setHecho({ ...hecho, deshecho: false, arrastrada: propuesto !== null });
    },
    cerrarAviso: () => {
      setHecho(null);
      setEnDuda(null);
      empezar();
    },
    deshacer: async () => {
      if (!hecho) return;
      const { antes } = hecho;
      const { reservaId, lugar, habitacion, version } = antes;
      const pedido = { reservaId, lugar, versionVista: version + 1, totalVisto: null };
      const quedo = await mandar(pedido);
      if (quedo) setHecho({ ...hecho, lugar, habitacion, total: quedo.total, deshecho: true });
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
