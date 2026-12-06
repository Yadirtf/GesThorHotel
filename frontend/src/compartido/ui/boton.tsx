import type { ButtonHTMLAttributes } from 'react';

import { cn } from './cn';

type VarianteBoton = 'primario' | 'secundario';

export interface PropiedadesBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variante?: VarianteBoton;
}

const estilosVariante: Record<VarianteBoton, string> = {
  primario: 'bg-selva-700 text-arena-50 hover:bg-selva-800',
  secundario: 'border border-selva-700 bg-transparent text-selva-800 hover:bg-selva-50',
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
        'inline-flex min-h-(--altura-control) items-center justify-center gap-2 rounded-lg px-(--relleno-control) text-(length:--texto-control) font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        estilosVariante[variante],
        className,
      )}
      {...resto}
    />
  );
}
