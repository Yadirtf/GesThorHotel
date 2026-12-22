import { useCallback } from 'react';

import { exito } from '@gesthor/dominio';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import type { SesionActiva } from '../dominio/sesion';
import type { ValorSesion } from './contexto-sesion';

/** Las dos formas de entrar: con contraseña, y con PIN en un dispositivo compartido (#66). */
export function useEntradas(casos: CasosSesion, iniciar: (activa: SesionActiva) => void) {
  const entrar = useCallback<ValorSesion['entrar']>(
    async (credenciales) => {
      const r = await casos.entrar(credenciales);
      if (!r.ok) return r;
      if (r.valor.tipo !== 'abierta') return exito(r.valor);
      iniciar(r.valor.sesion);
      return exito({ tipo: 'abierta', perfil: r.valor.sesion.perfil });
    },
    [casos, iniciar],
  );

  const entrarConPin = useCallback<ValorSesion['entrarConPin']>(
    async (miembroId, pin) => {
      const r = await casos.entrarConPin(miembroId, pin);
      if (!r.ok) return r;
      iniciar(r.valor);
      return exito(r.valor.perfil);
    },
    [casos, iniciar],
  );

  return { entrar, entrarConPin };
}
