import type { ReactNode } from 'react';

import { cn } from '@/compartido/ui/cn';
import { Icono, type NombreIcono } from '@/compartido/ui/iconos';

export interface ConTexto {
  /** Muestra siempre el nombre, a todo lo ancho (en la hoja del menú). Si no, en el celular solo se ve el icono. */
  readonly conTexto?: boolean;
}

export interface PropiedadesBotonAlternar extends ConTexto {
  readonly activo: boolean;
  readonly alAlternar: () => void;
  readonly icono: NombreIcono;
  /** Nombre del botón: el lector de pantalla siempre lo lee. */
  readonly children: ReactNode;
}

/** Botón de dos estados (aria-pressed) para las preferencias de la barra superior. */
export function BotonAlternar({
  activo,
  alAlternar,
  icono,
  children,
  conTexto = false,
}: PropiedadesBotonAlternar) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={alAlternar}
      className={cn(
        'inline-flex min-h-(--altura-control) shrink-0 min-w-(--altura-control) items-center justify-center gap-2 rounded-control px-2.5 text-(length:--texto-control) font-medium text-texto-suave transition-colors duration-150 hover:bg-superficie-alterna hover:text-texto aria-pressed:bg-superficie-alterna aria-pressed:text-primario sm:px-3',
        conTexto && 'w-full justify-start gap-3 px-3',
      )}
    >
      <Icono nombre={icono} />
      <span className={conTexto ? undefined : 'sr-only sm:not-sr-only'}>{children}</span>
    </button>
  );
}
