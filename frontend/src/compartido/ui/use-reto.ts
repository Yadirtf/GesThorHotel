import { useCallback, useEffect, useRef, useState } from 'react';

import type { RetoHumano } from '../dominio/reto-humano';

/**
 * Estado del reto en un formulario: el token vigente, cómo pedir uno nuevo tras cada envío fallido (son de un
 * solo uso) y el envío que espera al token. Si la persona envía mientras el reto aún se resuelve, el
 * formulario se envía solo en cuanto llega el token, sin pedirle que vuelva a pulsar.
 */
export function useReto(reto: RetoHumano | null, enviar: (token: string | null) => void) {
  const [token, setToken] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [esperando, setEsperando] = useState(false);
  // Refs para que la casilla reciba un alCambiar estable y siempre envíe con lo último escrito.
  const enviarActual = useRef(enviar);
  const esperandoActual = useRef(false);
  useEffect(() => {
    enviarActual.current = enviar;
  });

  const esperar = useCallback((valor: boolean) => {
    esperandoActual.current = valor;
    setEsperando(valor);
  }, []);

  const alCambiar = useCallback(
    (nuevo: string | null) => {
      setToken(nuevo);
      if (nuevo === null || !esperandoActual.current) return;
      esperar(false);
      enviarActual.current(nuevo);
    },
    [esperar],
  );

  /** Pide un token nuevo; con `reenviar`, el formulario sale solo en cuanto llegue. */
  const reiniciar = useCallback(
    (reenviar = false) => {
      setToken(null);
      esperar(reenviar);
      setVuelta((previa) => previa + 1);
    },
    [esperar],
  );

  /** Envía ya si no hay reto o si ya está resuelto; si no, deja el envío esperando al token. */
  const pedirEnvio = useCallback(() => {
    if (reto === null || token !== null) enviarActual.current(token);
    else esperar(true);
  }, [reto, token, esperar]);

  return {
    reto,
    token,
    /** Hay un envío esperando a que se resuelva el reto. */
    esperando,
    alCambiar,
    reiniciar,
    pedirEnvio,
    /** `key` de la casilla: cambia en cada reinicio. */
    clave: vuelta,
  };
}

export type EstadoReto = ReturnType<typeof useReto>;
