import { useCallback, useEffect, useRef } from 'react';

/**
 * Tras elegir en el menú, el foco pasa al contenido: con teclado o lector de pantalla no hay que recorrer el menú
 * otra vez. Si la pantalla nueva ya puso el foco en un campo suyo, se respeta.
 */
export function useFocoAlNavegar(ruta: string): () => void {
  const desdeMenu = useRef(false);
  useEffect(() => {
    if (!desdeMenu.current) return;
    desdeMenu.current = false;
    const contenido = document.getElementById('contenido');
    if (contenido && !contenido.contains(document.activeElement)) contenido.focus();
  }, [ruta]);
  return useCallback(() => {
    desdeMenu.current = true;
  }, []);
}
