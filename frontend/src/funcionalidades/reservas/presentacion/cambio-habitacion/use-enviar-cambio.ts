import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  type ErrorDeHabitacion,
  type PedidoDeHabitacion,
  sigueSinSaberse,
} from '../../dominio/cambio-habitacion';
import { useServicioReservas } from '../contexto-reservas';
import { useAlVolverInternet } from '../use-al-volver-internet';
import { useAnotarReserva } from '../use-reservas';

export interface EnvioDeCambio {
  readonly pedido: PedidoDeHabitacion;
  readonly anterior: string;
  readonly nueva: string;
}
interface Duda {
  readonly envio: EnvioDeCambio;
  readonly error: ErrorDeHabitacion;
  readonly intentos: number;
}

/** Nadie cambia la llave sin respuesta de la API. Al salir y volver, la página ya dice en cuál quedó. */
export function useEnviarCambio(
  sedeId: string,
  releer: () => Promise<void>,
  /** Donde está según lo último que se leyó. */
  estaEn: string | null,
) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const anotar = useAnotarReserva(sedeId);
  const [enviando, setEnviando] = useState(false);
  const [duda, setDuda] = useState<Duda | null>(null);
  const [rechazo, setRechazo] = useState<{ error: ErrorDeHabitacion; numero: string } | null>(null);
  const [hecho, setHecho] = useState<EnvioDeCambio | null>(null);
  const enCurso = useRef(false);
  // Al releer ya aparece en la que se pidió: quedó, aunque la respuesta se haya perdido.
  if (duda && !enviando && estaEn === duda.envio.pedido.habitacionId) {
    setHecho(duda.envio);
    setDuda(null);
  }

  const mandar = useCallback(
    async (envio: EnvioDeCambio, intentos: number) => {
      if (enCurso.current) return;
      enCurso.current = true;
      setEnviando(true);
      setRechazo(null);
      const r = await servicio.cambiarDeHabitacion(envio.pedido);
      if (r.ok) {
        anotar(r.valor);
        setDuda(null);
        setHecho(envio);
      } else if (sigueSinSaberse(r.error, intentos > 0)) {
        setDuda({ envio, error: r.error, intentos: intentos + 1 });
      } else {
        // Antes de decir por qué no, se mira cómo quedó todo.
        await releer();
        setDuda(null);
        setRechazo({ error: r.error, numero: envio.nueva });
      }
      for (const que of ['calendario', 'limpieza']) {
        void consultas.invalidateQueries({ queryKey: [que, sedeId] });
      }
      enCurso.current = false;
      setEnviando(false);
    },
    [servicio, anotar, releer, consultas, sedeId],
  );
  const ultimo = useRef(mandar);
  useEffect(() => {
    ultimo.current = mandar;
  });
  const reintentar = useCallback(() => {
    if (duda) void ultimo.current(duda.envio, duda.intentos);
  }, [duda]);
  useAlVolverInternet(duda !== null, reintentar);

  return {
    ...{ enviando, duda, rechazo, hecho, reintentar },
    /** Se mandó y todavía no se sabe si quedó. */
    sinRespuesta: enviando || duda !== null,
    enviar: (envio: EnvioDeCambio) => void mandar(envio, 0),
    olvidar: () => {
      setRechazo(null);
    },
  };
}
