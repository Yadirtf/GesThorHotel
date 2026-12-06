import type { ReactNode } from 'react';

import { cn } from './cn';

export type TonoInsignia = 'exito' | 'advertencia' | 'peligro' | 'neutro';

export interface PropiedadesInsigniaEstado {
  readonly tono: TonoInsignia;
  readonly children: ReactNode;
  readonly className?: string;
}

// Cada tono combina color y un símbolo: el estado no depende solo del color.
const estilosTono: Record<TonoInsignia, { clases: string; simbolo: string }> = {
  exito: { clases: 'bg-selva-50 text-selva-800 ring-selva-600/30', simbolo: '●' },
  advertencia: { clases: 'bg-ambar-50 text-ambar-800 ring-ambar-700/30', simbolo: '▲' },
  peligro: { clases: 'bg-peligro-50 text-peligro-800 ring-peligro-700/30', simbolo: '■' },
  neutro: { clases: 'bg-arena-100 text-tinta-suave ring-arena-300', simbolo: '○' },
};

/** Etiqueta corta de estado (operativo, degradado, caído...). */
export function InsigniaEstado({ tono, children, className }: PropiedadesInsigniaEstado) {
  const { clases, simbolo } = estilosTono[tono];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium ring-1 ring-inset',
        clases,
        className,
      )}
    >
      <span aria-hidden="true">{simbolo}</span>
      {children}
    </span>
  );
}
