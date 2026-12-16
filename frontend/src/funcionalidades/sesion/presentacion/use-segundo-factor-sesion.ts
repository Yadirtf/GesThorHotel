import { exito } from '@gesthor/dominio';
import { useCallback } from 'react';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import type { SesionActiva } from '../dominio/sesion';
import type { ValorSesion } from './contexto-sesion';

/**
 * El segundo paso de entrar (#62) en el estado de la sesión. No la da por iniciada al instante: devuelve
 * `abrir`, para que la pantalla muestre antes lo que la persona debe ver (sus códigos, cuántos le quedan).
 */
export function useSegundoFactorSesion(
  casos: CasosSesion,
  iniciar: (activa: SesionActiva) => void,
): Pick<ValorSesion, 'verificarCodigo' | 'activarSegundoFactor'> {
  const verificarCodigo = useCallback<ValorSesion['verificarCodigo']>(
    async (desafio, codigo) => {
      const r = await casos.verificarCodigo(desafio, codigo);
      if (!r.ok) return r;
      return exito({
        ...r.valor,
        abrir: () => {
          iniciar(r.valor);
        },
      });
    },
    [casos, iniciar],
  );

  const activarSegundoFactor = useCallback<ValorSesion['activarSegundoFactor']>(
    async (desafio, codigo) => {
      const r = await casos.activarSegundoFactor(desafio, codigo);
      if (!r.ok) return r;
      return exito({
        ...r.valor,
        abrir: () => {
          iniciar(r.valor);
        },
      });
    },
    [casos, iniciar],
  );

  return { verificarCodigo, activarSegundoFactor };
}
