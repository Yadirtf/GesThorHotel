import { useState } from 'react';

import { useReto } from '@/compartido/ui/use-reto';

import { useSesion } from './contexto-sesion';

/**
 * Reto de Turnstile al entrar (#153): solo aparece cuando la API lo pide porque ese correo pasó el tope de
 * intentos. Entonces el intento se repite solo en cuanto se resuelve, sin volver a pulsar «Entrar». Desde ahí
 * cada intento lleva un token nuevo, porque cada uno sirve una sola vez. Lo usa también el formulario de unirse
 * a un hotel con una cuenta existente, que prueba la misma contraseña y cuenta en el mismo tope (#170).
 */
export function useRetoEntrada(enviar: (token: string | null) => void) {
  const { retoHumano } = useSesion();
  const [pedido, setPedido] = useState(false);
  const reto = useReto(pedido ? retoHumano : null, enviar);

  return {
    reto,
    /** La casilla se muestra solo si la API la pidió y hay Turnstile configurado. */
    visible: pedido && retoHumano !== null,
    /** Tras un intento fallido el token ya se gastó; si la API pidió el reto, se reintenta al resolverlo. */
    alFallar(error: { readonly tipo: string }) {
      const pideReto = error.tipo === 'verificacion' && retoHumano !== null;
      if (pideReto) setPedido(true);
      reto.reiniciar(pideReto);
    },
    pedirEnvio: reto.pedirEnvio,
  };
}
