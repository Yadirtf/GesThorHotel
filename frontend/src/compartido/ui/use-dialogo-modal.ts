import { useEffect, useRef } from 'react';

/**
 * Abre y cierra un <dialog> como modal según `abierto` y devuelve el foco a quien lo abrió.
 * `alCerrarNativo` va en onClose: llama a `alCerrar` solo si lo cerró la persona, no el código.
 */
export function useDialogoModal(abierto: boolean, alCerrar: () => void) {
  const referencia = useRef<HTMLDialogElement>(null);
  const cierrePorCodigo = useRef(false);

  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo || !abierto) return;
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialogo.open) dialogo.showModal();
    // El navegador enfoca lo primero que halla, que es «Cerrar».
    dialogo.querySelector<HTMLElement>('[data-foco-inicial]')?.focus();
    return () => {
      if (dialogo.open) {
        cierrePorCodigo.current = true;
        dialogo.close();
      }
      anterior?.focus();
    };
  }, [abierto]);

  const alCerrarNativo = () => {
    if (cierrePorCodigo.current) {
      cierrePorCodigo.current = false;
      return;
    }
    alCerrar();
  };

  return { referencia, alCerrarNativo };
}
