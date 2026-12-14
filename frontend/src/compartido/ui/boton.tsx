import type { ButtonHTMLAttributes } from 'react';

import { cn } from './cn';

export type VarianteBoton = 'primario' | 'secundario' | 'peligro' | 'fantasma';

export interface PropiedadesBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variante?: VarianteBoton;
}

const estilosVariante: Record<VarianteBoton, string> = {
  primario: 'bg-primario text-sobre-primario hover:bg-primario-hover',
  secundario: 'border border-primario bg-transparent text-texto hover:bg-superficie-alterna',
  peligro: 'bg-peligro text-sobre-peligro hover:opacity-90',
  fantasma: 'bg-transparent text-texto underline-offset-4 hover:underline',
};

/** Botón base. Su altura y texto crecen en la densidad "guiada". */
export function Boton({
  variante = 'primario',
  className,
  type = 'button',
  ...resto
}: PropiedadesBoton) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-(--altura-control) items-center justify-center gap-2 rounded-lg px-(--relleno-control) text-(length:--texto-control) font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-70',
        estilosVariante[variante],
        className,
      )}
      {...resto}
    />
  );
}
