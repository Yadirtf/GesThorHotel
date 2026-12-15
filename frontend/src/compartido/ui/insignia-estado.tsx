import type { ReactNode } from 'react';

import { cn } from './cn';
import { Icono } from './iconos';
import { estilosTono, type Tono } from './tonos';

export type TonoInsignia = Exclude<Tono, 'info'>;

export interface PropiedadesInsigniaEstado {
  readonly tono: TonoInsignia;
  readonly children: ReactNode;
  readonly className?: string;
}

/** Etiqueta corta de estado (operativo, degradado, caído...). */
export function InsigniaEstado({ tono, children, className }: PropiedadesInsigniaEstado) {
  const { clases, icono } = estilosTono[tono];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium ring-1 ring-current/25 ring-inset',
        clases,
        className,
      )}
    >
      <Icono nombre={icono} className="size-[1.1em]" />
      {children}
    </span>
  );
}
