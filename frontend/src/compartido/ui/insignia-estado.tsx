import type { ReactNode } from 'react';

import { cn } from './cn';
import { Icono, type NombreIcono } from './iconos';
import { estilosTono, type Tono } from './tonos';

export type TonoInsignia = Exclude<Tono, 'info'>;

export interface PropiedadesInsigniaEstado {
  readonly tono: TonoInsignia;
  readonly children: ReactNode;
  readonly className?: string;
  /** Otro icono que el del tono (p. ej. una persona para «Tú»). */
  readonly icono?: NombreIcono;
}

/** Etiqueta corta de estado (operativo, degradado, caído...). */
export function InsigniaEstado({ tono, children, className, icono }: PropiedadesInsigniaEstado) {
  const { clases, icono: iconoTono } = estilosTono[tono];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-sans text-sm font-medium ring-1 ring-current/25 ring-inset',
        clases,
        className,
      )}
    >
      <Icono nombre={icono ?? iconoTono} className="size-[1.1em]" />
      {children}
    </span>
  );
}
