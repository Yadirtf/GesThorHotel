import type { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

/**
 * El saldo que la persona alcanzó a ver en un diálogo que mueve dinero. Si cambia mientras escribe, el primer toque solo lo
 * muestra: nada se manda con un valor que no vio.
 */
export function useSaldoVisto(
  saldo: Dinero,
  {
    de = '',
    alRetomar,
    yaSeDice,
  }: {
    /** De qué es el saldo: al cambiar de cuenta se empieza de nuevo. */
    readonly de?: string | number | null;
    /** El que vio en el intento que retoma. */
    readonly alRetomar?: Dinero | undefined;
    /** Se está mandando, o la API ya contestó que cambió. */
    readonly yaSeDice: boolean;
  },
) {
  const [visto, setVisto] = useState({ de, saldo: alRetomar ?? saldo });
  /** Cuántas veces se detuvo el envío para mostrarlo. */
  const [detenido, setDetenido] = useState(0);
  if (visto.de !== de) setVisto({ de, saldo });
  const cambio = !yaSeDice && visto.de === de && !visto.saldo.esIgualA(saldo);
  return {
    cambio,
    detenido,
    avisar: cambio || (detenido > 0 && !yaSeDice),
    /** Al confirmar: false si primero tiene que ver el nuevo. */
    reconocer: (): boolean => {
      setVisto({ de, saldo });
      setDetenido((veces) => (cambio ? veces + 1 : 0));
      return !cambio;
    },
  };
}
export type SaldoVisto = ReturnType<typeof useSaldoVisto>;
