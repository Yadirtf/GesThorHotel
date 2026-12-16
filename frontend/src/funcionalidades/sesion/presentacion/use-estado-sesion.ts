import { useQueryClient } from '@tanstack/react-query';

import { exito } from '@gesthor/dominio';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import type { Sesion, ValorSesion } from './contexto-sesion';
import { useRenovacion } from './use-renovacion';

/**
 * Estado de la sesión de la app: la recupera con la cookie al abrir, la mantiene renovada y la olvida al
 * salir o cuando la API dice que terminó (por ejemplo, la cerraron desde otro dispositivo). Al cambiar de
 * persona se vacía el caché de consultas: en el equipo de recepción, quien entra después no ve lo que
 * consultó quien salió.
 */
export function useEstadoSesion(casos: CasosSesion): Omit<ValorSesion, 'retoHumano'> {
  const [sesion, setSesion] = useState<Sesion>({ estado: 'comprobando' });
  const consultas = useQueryClient();
  const alTerminar = useCallback(() => {
    consultas.clear();
    setSesion({ estado: 'anonima', terminada: true });
  }, [consultas]);
  const programar = useRenovacion(casos, alTerminar);

  useEffect(() => {
    let vigente = true;
    void casos.recuperar().then((r) => {
      if (!vigente) return;
      if (!r.ok) {
        setSesion({ estado: 'anonima', terminada: false });
        return;
      }
      setSesion({ estado: 'activa', perfil: r.valor.perfil });
      programar(r.valor.venceEn);
    });
    return () => {
      vigente = false;
    };
  }, [casos, programar]);

  const entrar = useCallback<ValorSesion['entrar']>(
    async (credenciales) => {
      const r = await casos.entrar(credenciales);
      if (!r.ok) return r;
      consultas.clear();
      setSesion({ estado: 'activa', perfil: r.valor.perfil });
      programar(r.valor.venceEn);
      return exito(r.valor.perfil);
    },
    [casos, programar, consultas],
  );

  /** Solo da la sesión por cerrada cuando el servidor lo confirma: en un equipo compartido importa. */
  const salir = useCallback<ValorSesion['salir']>(async () => {
    const r = await casos.salir();
    if (r.ok) {
      programar(null);
      consultas.clear();
      setSesion({ estado: 'anonima', terminada: false });
    }
    return r;
  }, [casos, programar, consultas]);

  return useMemo(() => ({ sesion, entrar, salir }), [sesion, entrar, salir]);
}
