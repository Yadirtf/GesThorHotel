import { useState } from 'react';

import { useSesion } from './contexto-sesion';

export interface Salida {
  /** Cómo se llama el botón: en un dispositivo compartido alguien más sigue el turno (#66). */
  readonly boton: 'Salir' | 'Cambiar de persona';
  readonly saliendo: boolean;
  /** El servidor no cerró la sesión: hay que decirlo, porque sigue abierta para el siguiente. */
  readonly fallo: boolean;
  readonly alTocar: () => void;
  /** Deja de decir que falló: la persona decidió quedarse. */
  readonly olvidar: () => void;
}

export interface OpcionesSalida {
  /** Pregunta antes de cerrar si hay algo sin guardar; false la deja abierta. */
  readonly antes?: () => boolean;
  /** Qué hacer después (la ruta lleva a la página para entrar). */
  readonly alSalir?: () => void;
}

/** Cerrar la sesión. Vive en la barra y no en el botón: la hoja del celular puede cerrarse antes de la respuesta. */
export function useSalida({ antes, alSalir }: OpcionesSalida): Salida {
  const { sesion, salir } = useSesion();
  const [saliendo, setSaliendo] = useState(false);
  const [fallo, setFallo] = useState(false);
  const alTocar = () => {
    if (saliendo || antes?.() === false) return;
    setSaliendo(true);
    setFallo(false);
    void salir().then((r) => {
      setSaliendo(false);
      if (r.ok) alSalir?.();
      else setFallo(true);
    });
  };
  const olvidar = () => {
    setFallo(false);
  };
  const compartido = sesion.estado === 'activa' && sesion.perfil.dispositivo !== null;
  return { boton: compartido ? 'Cambiar de persona' : 'Salir', saliendo, fallo, alTocar, olvidar };
}
