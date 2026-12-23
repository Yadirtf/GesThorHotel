import { useEffect, useState } from 'react';

/** Lo escrito, cuando la persona deja de escribir por `esperaMs`: así no se pregunta en cada tecla. */
export function useTextoQuieto(texto: string, esperaMs: number) {
  const [quieto, setQuieto] = useState(texto);
  useEffect(() => {
    const reloj = setTimeout(() => {
      setQuieto(texto);
    }, esperaMs);
    return () => {
      clearTimeout(reloj);
    };
  }, [texto, esperaMs]);
  return {
    quieto,
    alDia: quieto === texto,
    /** Sin esperar más. */
    asentar: () => {
      setQuieto(texto);
    },
  };
}
