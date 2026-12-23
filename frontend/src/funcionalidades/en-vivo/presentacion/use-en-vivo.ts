import { useEffect, useState } from 'react';

import type { TemaEnVivo } from '../dominio/tema';
import { useCanalEnVivo } from './contexto-en-vivo';

/** Todos los equipos se enteran a la vez: sin esto preguntarían en el mismo instante. */
const DISPERSION_MS = 500;
/** Con muchos cambios seguidos se lee una vez cada tanto; el último nunca se pierde. */
const ENTRE_LECTURAS_MS = 10_000;

/** Con aviso basta un repaso de vez en cuando, por si alguno se perdió; sin él hay que preguntar seguido. */
const REPASO_MS = 120_000;
const SIN_AVISOS_MS = 20_000;

/**
 * Llama a `releer` cuando algo de ese tema cambia en la sede, y al conectar, por lo que haya pasado antes. Devuelve cada
 * cuánto conviene releer por si acaso. `activa` en false suelta la conexión.
 */
export function useEnVivo(
  tema: TemaEnVivo,
  sedeId: string,
  activa: boolean,
  releer: () => unknown,
): number {
  const canal = useCanalEnVivo();
  const [conectado, setConectado] = useState(false);
  useEffect(() => {
    if (!activa) return;
    let ultima = -Infinity;
    let espera: number | undefined;
    const pedir = () => {
      // Con la pestaña oculta no se lee: al volver a ella se relee siempre.
      if (espera !== undefined || document.visibilityState === 'hidden') return;
      const falta = Math.max(0, ultima + ENTRE_LECTURAS_MS - Date.now());
      espera = window.setTimeout(
        () => {
          espera = undefined;
          ultima = Date.now();
          releer();
        },
        falta + Math.random() * DISPERSION_MS,
      );
    };
    const dejar = canal.escuchar(sedeId, {
      alCambiar: (cambio) => {
        if (cambio === tema) pedir();
      },
      alConectar: (si) => {
        setConectado(si);
        if (si) pedir();
      },
    });
    return () => {
      dejar();
      window.clearTimeout(espera);
      setConectado(false);
    };
  }, [canal, tema, sedeId, activa, releer]);
  return conectado ? REPASO_MS : SIN_AVISOS_MS;
}
