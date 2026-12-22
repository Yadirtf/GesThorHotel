import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import type { Pestanas } from '../aplicacion/puertos/pestanas';
import type { Sesion, ValorSesion } from './contexto-sesion';

/**
 * Las dos formas de cerrar: la persona sale, o nadie usa un dispositivo compartido (#203). Y contarle a la API que
 * sí lo usan, para que no la cierre ella.
 */
export function useCierreSesion(
  casos: CasosSesion,
  pestanas: Pestanas,
  sesion: Sesion,
  setSesion: Dispatch<SetStateAction<Sesion>>,
  programar: (venceEn: Date | null) => void,
): Pick<ValorSesion, 'salir' | 'actualizarPerfil' | 'cerrarPorFaltaDeUso'> {
  const consultas = useQueryClient();

  /** Solo da la sesión por cerrada cuando el servidor lo confirma: en un equipo compartido importa. */
  const salir = useCallback<ValorSesion['salir']>(async () => {
    const r = await casos.salir();
    if (r.ok) {
      programar(null);
      consultas.clear();
      setSesion({ estado: 'anonima', terminada: false });
    }
    return r;
  }, [casos, programar, consultas, setSesion]);

  /** La cerró otra pestaña, o la cookie ya es de otra persona: nada de lo cargado aquí debe seguir a la vista. */
  const olvidar = useCallback(() => {
    programar(null);
    casos.olvidar();
    consultas.clear();
    setSesion((previa) =>
      previa.estado === 'activa' ? { estado: 'anonima', terminada: true } : previa,
    );
  }, [casos, programar, consultas, setSesion]);
  useEffect(() => pestanas.alCerrarOtra(olvidar), [pestanas, olvidar]);

  const correo = useRef<string | null>(null);
  useEffect(() => {
    correo.current = sesion.estado === 'activa' ? sesion.perfil.correo : null;
  }, [sesion]);

  /** Un fallo no saca a nadie: al despertar el token puede estar vencido y el renovador lo está cambiando. */
  const actualizarPerfil = useCallback(async () => {
    const r = await casos.perfil();
    if (!r.ok) return false;
    if (correo.current !== null && correo.current !== r.valor.correo) olvidar();
    else {
      setSesion((previa) =>
        previa.estado === 'activa' ? { estado: 'activa', perfil: r.valor } : previa,
      );
    }
    return true;
  }, [casos, olvidar, setSesion]);

  /** Al instante y sin esperar a la API: puede que ya no haya nadie frente a la pantalla. */
  const cerrarPorFaltaDeUso = useCallback(
    (perdioCambios: boolean) => {
      programar(null);
      casos.abandonar();
      consultas.clear();
      setSesion({ estado: 'anonima', terminada: true, faltaDeUso: { perdioCambios } });
    },
    [casos, consultas, programar, setSesion],
  );

  return useMemo(
    () => ({ salir, actualizarPerfil, cerrarPorFaltaDeUso }),
    [salir, actualizarPerfil, cerrarPorFaltaDeUso],
  );
}
