import type { ReactNode } from 'react';

import { cn } from './cn';

export interface PropiedadesPagina {
  readonly children: ReactNode;
  /** "angosta" para formularios y lectura; "ancha" para tableros y tablas. */
  readonly ancho?: 'angosta' | 'normal' | 'ancha';
  readonly className?: string;
}

const anchos = { angosta: 'max-w-2xl', normal: 'max-w-5xl', ancha: 'max-w-7xl' } as const;

/** Marco de toda pantalla de trabajo: el mismo margen y el mismo ritmo vertical en toda la app. */
export function Pagina({ children, ancho = 'normal', className }: PropiedadesPagina) {
  return (
    <div
      className={cn(
        'mx-auto w-full space-y-8 px-4 py-8 sm:px-6 sm:py-12',
        anchos[ancho],
        className,
      )}
    >
      {children}
    </div>
  );
}
