import type { ReactNode } from 'react';

export interface PropiedadesBotonAlternar {
  readonly activo: boolean;
  readonly alAlternar: () => void;
  readonly children: ReactNode;
}

/** Botón de dos estados (aria-pressed) para las preferencias de la barra superior. */
export function BotonAlternar({ activo, alAlternar, children }: PropiedadesBotonAlternar) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={alAlternar}
      className="min-h-(--altura-control) rounded-lg border border-primario px-(--relleno-control) text-(length:--texto-control) font-semibold text-primario hover:bg-superficie-alterna aria-pressed:bg-primario aria-pressed:text-sobre-primario"
    >
      {children}
    </button>
  );
}
