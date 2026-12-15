import type { ReactNode } from 'react';

import { cn } from './cn';

export interface PropiedadesBarraAcciones {
  /** Botones: el principal va de último (a la derecha en escritorio, abajo en celular). */
  readonly children: ReactNode;
  /**
   * Texto corto a la izquierda: cuánto falta, cuándo se guardó, qué pasa al enviar. No se anuncia
   * en vivo (cambiaría con cada tecla); lo que importa al enviar lo dicen los avisos.
   */
  readonly estado?: ReactNode;
  /** Pegada al borde inferior mientras se recorre un formulario largo. */
  readonly fija?: boolean;
  readonly className?: string;
}

/**
 * Pie de formulario con sus acciones. Fija, la acción principal nunca queda fuera de la vista en el
 * celular, y el fondo translúcido deja ver que hay más contenido debajo.
 */
export function BarraAcciones({
  children,
  estado,
  fija = false,
  className,
}: PropiedadesBarraAcciones) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-3 border-t border-borde pt-5 sm:flex-row sm:items-center sm:justify-between',
        fija &&
          'sticky bottom-0 z-10 -mx-6 bg-superficie/90 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:-mx-8 sm:px-8',
        className,
      )}
    >
      <div className="min-h-5 text-detalle text-texto-suave">{estado}</div>
      <div className="flex flex-col-reverse gap-3 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        {children}
      </div>
    </div>
  );
}
