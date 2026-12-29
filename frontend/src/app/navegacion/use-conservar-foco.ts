import { useEffect, useLayoutEffect, useRef } from 'react';

/** Al cambiar `pantalla` por otra igual con lo mismo dentro, el foco vuelve al elemento con el mismo id. */
export function useConservarFoco(pantalla: boolean): void {
  const ultimo = useRef<string | undefined>(undefined);
  useEffect(() => {
    const anotar = ({ target }: FocusEvent) => {
      ultimo.current = target instanceof Element ? target.closest('main [id]')?.id : undefined;
    };
    document.addEventListener('focusin', anotar);
    return () => {
      document.removeEventListener('focusin', anotar);
    };
  }, []);
  useLayoutEffect(() => {
    if (ultimo.current === undefined || document.activeElement !== document.body) return;
    document.getElementById(ultimo.current)?.focus({ preventScroll: true });
  }, [pantalla]);
}
