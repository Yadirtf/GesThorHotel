import { useEffect } from 'react';

/**
 * El acceso vive solo en esta pestaña (#118). Un enlace abierto en otra mostraría el hotel propio, sin la franja y pudiendo
 * guardar: mientras se mira, Ctrl+clic, Mayús+clic y el botón del medio no abren nada.
 */
export function useSinOtrasPestanas(): void {
  useEffect(() => {
    const frenar = (evento: MouseEvent) => {
      const aparte = evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.button === 1;
      const enlace = evento.target instanceof Element ? evento.target.closest('a[href]') : null;
      if (aparte && enlace instanceof HTMLAnchorElement && enlace.origin === globalThis.origin) {
        evento.preventDefault();
      }
    };
    document.addEventListener('click', frenar, true);
    document.addEventListener('auxclick', frenar, true);
    return () => {
      document.removeEventListener('click', frenar, true);
      document.removeEventListener('auxclick', frenar, true);
    };
  }, []);
}
