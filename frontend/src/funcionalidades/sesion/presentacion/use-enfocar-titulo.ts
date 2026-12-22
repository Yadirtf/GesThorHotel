import { useEffect, useRef } from 'react';

/**
 * Al cambiar de etapa el botón pulsado desaparece y el foco caería en la página: lo lleva al título nuevo,
 * para que el lector de pantalla lo anuncie y el teclado siga desde ahí. No en la primera carga ni en el paso
 * del código, que ya enfoca su campo.
 */
export function useEnfocarTitulo(etapa: string) {
  const contenedor = useRef<HTMLDivElement>(null);
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    if (etapa === 'codigo' || etapa === 'pin' || etapa === 'contrasena') return;
    const titulo = contenedor.current?.querySelector('h1');
    if (!titulo) return;
    titulo.tabIndex = -1;
    titulo.focus();
  }, [etapa]);
  return contenedor;
}
