import { useCallback, useEffect, useState } from 'react';

import type { Pestanas } from '../aplicacion/puertos/pestanas';
import { CONTAR_USO_CADA_MS, faseDeUso } from '../dominio/inactividad';

/** Tocar, escribir o desplazarse. Mover el ratón no cuenta: un roce en la mesa mantendría abierta la sesión. */
const USOS = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
const REVISAR_CADA_MS = 1000;
/** Si contarle el uso a la API falla (sin red, token por renovar), se intenta otra vez pronto. */
const REINTENTO_MS = 30_000;

export interface OpcionesInactividad {
  /** Solo con sesión en un dispositivo compartido. */
  readonly activa: boolean;
  readonly pestanas: Pestanas;
  /** Le cuenta a la API que hay alguien; false si no se pudo. */
  readonly contarUso: () => Promise<boolean>;
  readonly alAgotar: () => void;
}

/**
 * Lleva la cuenta de cuánto hace que nadie usa el dispositivo. Devuelve los segundos que quedan en el último minuto
 * (null antes) y cómo seguir. Con el aviso a la vista solo «Seguir trabajando» la reinicia. Las tres funciones deben
 * ser estables.
 */
export function useInactividad({ activa, pestanas, contarUso, alAgotar }: OpcionesInactividad) {
  const [segundos, setSegundos] = useState<number | null>(null);

  useEffect(() => {
    if (!activa) return;
    pestanas.anotarUso(Date.now());
    let contadoEn = Date.now();
    let proximoIntento = contadoEn + CONTAR_USO_CADA_MS;
    let cerrada = false;
    const fase = () => {
      const ahora = Date.now();
      const ultimo = pestanas.ultimoUso() ?? ahora;
      // Si corrigieron el reloj del equipo hacia atrás, una hora futura alargaría la sesión: cuenta como ahora.
      if (ultimo > ahora) pestanas.anotarUso(ahora);
      return faseDeUso(Math.min(ultimo, ahora), ahora);
    };

    const contar = () => {
      const ahora = Date.now();
      if ((pestanas.ultimoUso() ?? 0) <= contadoEn || ahora < proximoIntento) return;
      proximoIntento = ahora + CONTAR_USO_CADA_MS;
      void contarUso().then((contado) => {
        if (contado) contadoEn = ahora;
        else proximoIntento = ahora + REINTENTO_MS;
      });
    };
    const revisar = () => {
      if (cerrada) return;
      const actual = fase();
      setSegundos(actual.tipo === 'por-cerrar' ? actual.segundos : null);
      if (actual.tipo === 'agotada') {
        cerrada = true;
        alAgotar();
      } else contar();
    };
    const alUsar = () => {
      // Al despertar un equipo suspendido, el primer toque no revive una sesión que ya debía estar cerrada.
      if (fase().tipo === 'en-uso') pestanas.anotarUso(Date.now());
      else revisar();
    };

    const reloj = setInterval(revisar, REVISAR_CADA_MS);
    document.addEventListener('visibilitychange', revisar);
    for (const evento of USOS) {
      window.addEventListener(evento, alUsar, { capture: true, passive: true });
    }
    return () => {
      clearInterval(reloj);
      setSegundos(null);
      document.removeEventListener('visibilitychange', revisar);
      for (const evento of USOS) window.removeEventListener(evento, alUsar, { capture: true });
    };
  }, [activa, pestanas, contarUso, alAgotar]);

  const seguir = useCallback(() => {
    pestanas.anotarUso(Date.now());
    setSegundos(null);
    void contarUso();
  }, [pestanas, contarUso]);

  return { segundos, seguir };
}
