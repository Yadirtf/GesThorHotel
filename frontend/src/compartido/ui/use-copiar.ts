import { useState } from 'react';

/**
 * Copia al portapapeles y recuerda si se pudo: sin permiso o sin portapapeles ('no') hay que mostrar el texto
 * para copiarlo a mano.
 */
export function useCopiar(texto: string): readonly ['si' | 'no' | null, () => void] {
  const [copiado, setCopiado] = useState<'si' | 'no' | null>(null);
  const copiar = () => {
    // En http o en navegadores viejos no hay portapapeles.
    if (typeof navigator.clipboard === 'undefined') {
      setCopiado('no');
      return;
    }
    navigator.clipboard.writeText(texto).then(
      () => {
        setCopiado('si');
      },
      () => {
        setCopiado('no');
      },
    );
  };
  return [copiado, copiar];
}
