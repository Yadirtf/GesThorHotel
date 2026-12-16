import { useEffect, useRef, type ReactNode } from 'react';

import { cn } from './cn';

/**
 * Lo que aparece como respuesta a una acción (un aviso, una confirmación): al montarse toma el foco y se
 * desplaza a la vista. En el celular el botón queda lejos del resultado y parecería que no pasó nada; el
 * lector de pantalla lo anuncia (WCAG 2.4.3 y 4.1.3).
 */
export function ZonaEnfocada({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    contenedor.current?.focus();
    contenedor.current?.scrollIntoView({ block: 'start' });
  }, []);
  return (
    <div ref={contenedor} tabIndex={-1} className={cn('scroll-mt-24 outline-none', className)}>
      {children}
    </div>
  );
}
