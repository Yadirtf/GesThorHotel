import { useState } from 'react';

import { useReto } from '@/compartido/ui/casilla-reto';

import type { ErrorSesion } from '../dominio/sesion';
import { useSesion } from './contexto-sesion';

/**
 * Reto de Turnstile al entrar (#153): solo aparece cuando la API lo pide porque ese correo pasó el tope de
 * intentos. Desde entonces cada intento lleva un token nuevo, porque cada token sirve una sola vez.
 */
export function useRetoEntrada() {
  const { retoHumano } = useSesion();
  const reto = useReto(retoHumano);
  const [pedido, setPedido] = useState(false);
  const [faltaba, setFaltaba] = useState(false);

  return {
    reto,
    /** La casilla se muestra solo si la API la pidió y hay Turnstile configurado. */
    visible: pedido && reto.reto !== null,
    /** Aviso bajo la casilla si intentó entrar sin resolverla. */
    faltaba: faltaba && !reto.listo,
    /** Tras un intento fallido: el token ya se gastó y, si la API lo pidió, desde ahora se exige. */
    alFallar(error: ErrorSesion) {
      if (error.tipo === 'verificacion') setPedido(true);
      reto.reiniciar();
      setFaltaba(false);
    },
    /** El token para este intento, o false si hay que esperar a que resuelva el reto. */
    tokenParaEnviar(): string | undefined | false {
      if (!pedido) return undefined;
      if (!reto.listo) {
        setFaltaba(true);
        return false;
      }
      return reto.token ?? undefined;
    },
  };
}
