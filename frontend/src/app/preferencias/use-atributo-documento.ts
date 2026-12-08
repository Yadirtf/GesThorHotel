import { useEffect, useState } from 'react';

/**
 * Estado que se refleja como `data-<atributo>` en <html>, donde lo leen los tokens CSS.
 * No se guarda en el navegador: la preferencia por usuario llegará con la sesión.
 */
export function useAtributoDocumento<T extends string>(
  atributo: string,
  inicial: () => T,
): readonly [T, (valor: T) => void] {
  const [valor, setValor] = useState<T>(inicial);
  useEffect(() => {
    document.documentElement.dataset[atributo] = valor;
  }, [atributo, valor]);
  return [valor, setValor];
}
