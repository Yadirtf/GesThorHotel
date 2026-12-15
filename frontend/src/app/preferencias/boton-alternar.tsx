import type { ReactNode } from 'react';

import { Icono, type NombreIcono } from '@/compartido/ui/iconos';

export interface PropiedadesBotonAlternar {
  readonly activo: boolean;
  readonly alAlternar: () => void;
  readonly icono: NombreIcono;
  /** Nombre del botón. En el celular solo se ve el icono, pero el lector de pantalla siempre lo lee. */
  readonly children: ReactNode;
}

/** Botón de dos estados (aria-pressed) para las preferencias de la barra superior. */
export function BotonAlternar({ activo, alAlternar, icono, children }: PropiedadesBotonAlternar) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={alAlternar}
      className="inline-flex min-h-(--altura-control) shrink-0 min-w-(--altura-control) items-center justify-center gap-2 rounded-control px-2.5 text-(length:--texto-control) font-medium text-texto-suave transition-colors duration-150 hover:bg-superficie-alterna hover:text-texto aria-pressed:bg-superficie-alterna aria-pressed:text-primario sm:px-3"
    >
      <Icono nombre={icono} />
      <span className="sr-only sm:not-sr-only">{children}</span>
    </button>
  );
}
