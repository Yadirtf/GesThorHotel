import { useCallback, useSyncExternalStore } from 'react';

/** Si la pantalla cumple una condición de CSS, y se entera cuando cambia. false donde no existe matchMedia (jsdom). */
export function useMedio(condicion: string): boolean {
  const suscribir = useCallback(
    (avisar: () => void) => {
      if (typeof globalThis.matchMedia !== 'function') return () => undefined;
      const medio = globalThis.matchMedia(condicion);
      medio.addEventListener('change', avisar);
      return () => {
        medio.removeEventListener('change', avisar);
      };
    },
    [condicion],
  );
  return useSyncExternalStore(
    suscribir,
    () => typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(condicion).matches,
  );
}
