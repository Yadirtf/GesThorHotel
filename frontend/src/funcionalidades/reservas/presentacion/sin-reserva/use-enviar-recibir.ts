import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Reserva } from '../../dominio/reserva';
import {
  type DudaSinReserva,
  type EnvioSinReserva,
  type ErrorSinReserva,
  sigueEnDuda,
  yaQuedo,
} from '../../dominio/sin-reserva';
import { useServicioReservas } from '../contexto-reservas';
import { useEnMemoria } from '../use-en-memoria';
import { useAnotarReserva } from '../use-reservas';

function useMontado() {
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);
  return montado;
}

function useAlVolverInternet(activo: boolean, reintentar: () => void) {
  useEffect(() => {
    if (!activo) return;
    window.addEventListener('online', reintentar);
    return () => {
      window.removeEventListener('online', reintentar);
    };
  }, [activo, reintentar]);
}

const SIN_DUDA = (): DudaSinReserva | null => null;

/** Un check-in sin confirmar no caduca: solo se va al aclararse, al descartarlo o al cerrar la sesión. */
export const useDuda = (sedeId: string) =>
  useEnMemoria(`recibir-en-duda/${sedeId}`, SIN_DUDA, Infinity);

interface AlAclararse {
  readonly alQuedar: (envio: EnvioSinReserva) => void;
  /** Solo si todavía se mira esta pantalla. */
  readonly alRecibir: (reserva: Reserva) => void;
  readonly alRechazar: (envio: EnvioSinReserva, error: ErrorSinReserva) => void;
}

/**
 * Nadie entrega la llave sin respuesta de la API. Desde que sale el pedido queda en duda: solo un sí o un rechazo
 * definitivo la aclaran, y repetirlo no lo hace dos veces. La respuesta se anota aunque ya no se mire esta pantalla.
 */
export function useEnviarRecibir(sedeId: string, { alQuedar, alRecibir, alRechazar }: AlAclararse) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const anotar = useAnotarReserva(sedeId);
  const [duda, cambiarDuda] = useDuda(sedeId);
  /** Un reintento no vuelve a mostrar el formulario: cambiar algo chocaría con lo que quizá ya quedó. */
  const [enviando, setEnviando] = useState<'primera' | 'reintento' | null>(null);
  const [rechazo, setRechazo] = useState<{ error: ErrorSinReserva; numero: string } | null>(null);
  const enCurso = useRef(false);
  const montado = useMontado();

  const mandar = async (envio: EnvioSinReserva, intentos: number) => {
    if (enCurso.current) return;
    enCurso.current = true;
    const habiaDuda = intentos > 0;
    setEnviando(habiaDuda ? 'reintento' : 'primera');
    setRechazo(null);
    if (!habiaDuda) cambiarDuda(() => ({ envio, intentos: 0, error: null }));
    const r = await servicio.recibirSinReserva(envio.pedido);
    enCurso.current = false;
    if (montado.current) setEnviando(null);
    void consultas.invalidateQueries({ queryKey: ['calendario', sedeId] });
    if (r.ok) {
      cambiarDuda(SIN_DUDA);
      anotar(r.valor);
      alQuedar(envio);
      if (montado.current) alRecibir(r.valor);
      return;
    }
    const { error } = r;
    if (sigueEnDuda(error, habiaDuda) || (habiaDuda && error === 'id-en-uso')) {
      cambiarDuda(() => ({ envio, intentos: intentos + 1, error }));
      return;
    }
    cambiarDuda(SIN_DUDA);
    alRechazar(envio, error);
    if (montado.current) setRechazo({ error, numero: envio.numero });
  };
  const ultimo = useRef(mandar);
  useEffect(() => {
    ultimo.current = mandar;
  });
  const reintentar = useCallback(() => {
    // Si se salió antes de la respuesta, volver a mandarlo ya es un reintento.
    if (duda && !yaQuedo(duda)) void ultimo.current(duda.envio, Math.max(duda.intentos, 1));
  }, [duda]);
  useAlVolverInternet(duda !== null, reintentar);

  return {
    ...{ duda, enviando, rechazo, reintentar },
    enviar: (envio: EnvioSinReserva) => void mandar(envio, 0),
    olvidar: () => {
      setRechazo(null);
    },
    descartar: () => {
      cambiarDuda(SIN_DUDA);
    },
  };
}
