import { useEffect, useRef } from 'react';

import { CasillaReto } from '@/compartido/ui/casilla-reto';

import { TEXTO_ESPERANDO_RETO } from './textos-sesion';
import type { useRetoEntrada } from './use-reto-entrada';

/**
 * La casilla de Turnstile de un formulario que prueba una contraseña (entrar o unirse a un hotel con una
 * cuenta existente). Solo aparece cuando la API la pidió, y se desplaza a la vista para que no pase de largo.
 */
export function RetoEntrada({ reto }: { readonly reto: ReturnType<typeof useRetoEntrada> }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const { reto: estado, visible } = reto;
  useEffect(() => {
    if (visible) contenedor.current?.scrollIntoView({ block: 'nearest' });
  }, [visible]);
  if (!visible || !estado.reto) return null;
  return (
    <div ref={contenedor}>
      <CasillaReto
        key={estado.clave}
        reto={estado.reto}
        accion="sesion"
        alCambiar={estado.alCambiar}
        error={estado.esperando ? TEXTO_ESPERANDO_RETO : undefined}
      />
    </div>
  );
}
