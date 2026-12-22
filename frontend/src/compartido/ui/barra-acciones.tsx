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
 * Pie de formulario con sus acciones, en una sola fila también en el celular para robar poca pantalla.
 * Fija, la acción principal nunca queda fuera de la vista, y el fondo translúcido deja ver que hay más
 * contenido debajo. Dentro de una Tarjeta llega a sus bordes con --relleno-tarjeta.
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
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-borde pt-4',
        fija &&
          'sticky bottom-0 z-10 -mx-(--relleno-tarjeta) bg-superficie/90 px-(--relleno-tarjeta) pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md',
        className,
      )}
    >
      {estado ? <div className="min-h-5 text-detalle text-texto-suave">{estado}</div> : null}
      <div className="ml-auto flex flex-1 flex-wrap justify-end gap-3 sm:flex-none">{children}</div>
    </div>
  );
}
