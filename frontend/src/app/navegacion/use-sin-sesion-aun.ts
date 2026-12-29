import { useEffect, useState } from 'react';

import { useSesion } from '@/funcionalidades/sesion';

/** Con poca señal la respuesta puede tardar 10 segundos: a los 4 ya se muestra lo guardado. */
const PACIENCIA_MS = 4_000;

/**
 * No se sabe si la sesión sigue viva (#104): `comprobando` si aún puede responder, y si ya falló, por qué.
 * null si se sabe, o si apenas se está abriendo la app.
 */
export function useSinSesionAun(): 'comprobando' | 'sin-senal' | 'servicio' | null {
  const { sesion } = useSesion();
  const comprobando = sesion.estado === 'comprobando';
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    if (!comprobando) return;
    const reloj = setTimeout(() => {
      setTarda(true);
    }, PACIENCIA_MS);
    return () => {
      clearTimeout(reloj);
    };
  }, [comprobando]);
  if (comprobando) return tarda ? 'comprobando' : null;
  return sesion.estado === 'anonima' ? (sesion.sinComprobar ?? null) : null;
}
