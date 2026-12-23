import { useEffect, useState } from 'react';

import type { EntradaVisible } from '../menu/armar-menu';

/** Las pantallas del menú donde hay algo que buscar. */
const CON_BUSQUEDA: readonly string[] = ['/huespedes', '/reservas', '/limpieza'];

export type EstadoBuscador = ReturnType<typeof useBuscador>;

/**
 * El buscador de la barra (#84): solo si en el menú hay algo que buscar. Vale para la pantalla en la que se abrió, y
 * Ctrl+K (⌘K en Mac) lo abre desde cualquiera, salvo encima de otro diálogo.
 */
export function useBuscador(ruta: string, menu: readonly EntradaVisible[] | null) {
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const donde = (menu ?? []).filter(
    (entrada) => CON_BUSQUEDA.includes(entrada.ruta) && !entrada.soloLoSuyo,
  );
  const disponible = donde.length > 0;
  useEffect(() => {
    if (!disponible) return;
    const alTeclear = (evento: KeyboardEvent) => {
      const combinado = (evento.ctrlKey || evento.metaKey) && !evento.altKey && !evento.shiftKey;
      if (!combinado || evento.key.toLowerCase() !== 'k') return;
      // También sobre otro diálogo: el navegador no debe llevarse el atajo a su barra.
      evento.preventDefault();
      if (!document.querySelector('dialog[open]')) setAbiertoEn(ruta);
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
    };
  }, [disponible, ruta]);
  return {
    disponible,
    menu: donde,
    abierto: disponible && abiertoEn === ruta,
    abrir: () => {
      setAbiertoEn(ruta);
    },
    cerrar: () => {
      setAbiertoEn(null);
    },
  };
}
