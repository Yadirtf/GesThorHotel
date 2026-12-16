import { useState } from 'react';

import type { PasoPendiente, Perfil } from '../dominio/sesion';
import type { SesionPorAbrir } from './contexto-sesion';

/**
 * Por dónde va al entrar: la contraseña, el código (o conectar la app) y, si hace falta, algo que ver antes de
 * seguir: los códigos de recuperación recién creados o cuántos le quedan (#62).
 */
export type Etapa =
  /** `cuenta`: lo que ya había escrito, para no pedirlo otra vez al volver. */
  | { readonly tipo: 'contrasena'; readonly cuenta: string }
  | (PasoPendiente & { readonly cuenta: string })
  | {
      readonly tipo: 'codigos';
      readonly codigos: readonly string[];
      readonly cuenta: string;
      readonly sesion: SesionPorAbrir;
    }
  | { readonly tipo: 'restantes'; readonly restantes: number; readonly sesion: SesionPorAbrir };

/** Las transiciones entre etapas. El desafío vive solo en memoria: recargar vuelve a la contraseña. */
export function useEtapasEntrar(alEntrar: (perfil: Perfil) => void) {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'contrasena', cuenta: '' });
  const abrir = (sesion: SesionPorAbrir) => {
    sesion.abrir();
    alEntrar(sesion.perfil);
  };
  return {
    etapa,
    volver: () => {
      setEtapa({ tipo: 'contrasena', cuenta: '' });
    },
    reintentar: () => {
      setEtapa({ tipo: 'contrasena', cuenta: 'cuenta' in etapa ? etapa.cuenta : '' });
    },
    pedirCodigo: (paso: PasoPendiente, cuenta: string) => {
      setEtapa({ ...paso, cuenta });
    },
    verificado: (sesion: SesionPorAbrir, restantes: number | null) => {
      if (restantes === null) abrir(sesion);
      else setEtapa({ tipo: 'restantes', restantes, sesion });
    },
    activado: (sesion: SesionPorAbrir, codigos: readonly string[], cuenta: string) => {
      setEtapa({ tipo: 'codigos', codigos, cuenta, sesion });
    },
    abrir,
  };
}
