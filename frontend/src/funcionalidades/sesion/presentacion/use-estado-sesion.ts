import { useQueryClient } from '@tanstack/react-query';

import { exito } from '@gesthor/dominio';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import type { SesionActiva } from '../dominio/sesion';
import type { Sesion, ValorSesion } from './contexto-sesion';
import { useRenovacion } from './use-renovacion';
import { useSegundoFactorSesion } from './use-segundo-factor-sesion';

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

  /** Da la sesión por iniciada: vacía lo consultado por quien estuvo antes y programa la renovación. */
  const iniciar = useCallback(
    (activa: SesionActiva) => {
      consultas.clear();
      setSesion({ estado: 'activa', perfil: activa.perfil });
      programar(activa.venceEn);
    },
    [consultas, programar],
  );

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

  const { verificarCodigo, activarSegundoFactor } = useSegundoFactorSesion(casos, iniciar);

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

  return useMemo(
    () => ({ sesion, entrar, verificarCodigo, activarSegundoFactor, salir }),
    [sesion, entrar, verificarCodigo, activarSegundoFactor, salir],
  );
}
