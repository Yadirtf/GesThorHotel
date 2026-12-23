import { useEffect, useRef } from 'react';

/**
 * Un segundo toque apurado cae en lo que acaba de aparecer bajo el dedo. Esto lo ignora: solo deja pasar la acción si
 * lo que se ve (`clave`) lleva a la vista al menos `ms`.
 */
export function useToqueDeliberado(clave: string, ms: number): (accion: () => void) => void {
  const aparecio = useRef(0);
  useEffect(() => {
    aparecio.current = performance.now();
  }, [clave]);
  return (accion) => {
    if (performance.now() - aparecio.current >= ms) accion();
  };
}
