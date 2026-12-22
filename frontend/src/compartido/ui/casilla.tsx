import { useId, type InputHTMLAttributes } from 'react';

import { cn } from './cn';

export interface PropiedadesCasilla extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'type'
> {
  readonly etiqueta: string;
}

/** Casilla de confirmación con la etiqueta como zona de toque completa (44 px de alto como mínimo). */
export function Casilla({ etiqueta, className, ...resto }: PropiedadesCasilla) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-1 text-texto',
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        className="size-5 shrink-0 cursor-pointer rounded accent-primario"
        {...resto}
      />
      <span className="min-w-0 break-words">{etiqueta}</span>
    </label>
  );
}
