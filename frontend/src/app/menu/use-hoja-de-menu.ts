import { useEffect, useState } from 'react';

/** El mismo ancho desde el que Tailwind (`lg`) muestra la barra lateral. */
const CON_BARRA_LATERAL = '(min-width: 64rem)';

/**
 * La hoja vale para la pantalla en la que se abrió: Atrás la cierra. Al girar la tableta y aparecer la barra lateral
 * también: oculta por CSS seguiría siendo modal y la página no respondería al toque.
 */
export function useHojaDeMenu(ruta: string) {
  const [abiertaEn, setAbiertaEn] = useState<string | null>(null);
  const abierta = abiertaEn === ruta;
  useEffect(() => {
    // jsdom y navegadores muy viejos no tienen matchMedia.
    if (!abierta || typeof globalThis.matchMedia !== 'function') return;
    const ancho = globalThis.matchMedia(CON_BARRA_LATERAL);
    const alCambiar = () => {
      if (ancho.matches) setAbiertaEn(null);
    };
    ancho.addEventListener('change', alCambiar);
    return () => {
      ancho.removeEventListener('change', alCambiar);
    };
  }, [abierta]);
  return {
    abierta,
    abrir: () => {
      setAbiertaEn(ruta);
    },
    cerrar: () => {
      setAbiertaEn(null);
    },
  };
}
