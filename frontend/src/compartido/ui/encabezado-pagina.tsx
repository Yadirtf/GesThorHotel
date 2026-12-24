import type { ReactNode } from 'react';

import { cn } from './cn';

export interface PropiedadesEncabezadoPagina {
  /** Palabra corta sobre el título que ubica (p. ej. "Recepción", "Paso 1 de 2"). */
  readonly antetitulo?: string;
  readonly titulo: ReactNode;
  readonly descripcion?: ReactNode;
  /** Acciones de la página (máximo una primaria), alineadas a la derecha en escritorio. */
  readonly acciones?: ReactNode;
  /** "grande" para portadas y acceso; "normal" para las pantallas de trabajo. */
  readonly tamano?: 'normal' | 'grande';
  readonly className?: string;
}

/**
 * Encabezado de toda pantalla: un único h1, una frase que dice para qué sirve y, si aplica, la acción
 * principal. Siempre en el mismo lugar para que el personal sepa dónde mirar.
 */
export function EncabezadoPagina({
  antetitulo,
  titulo,
  descripcion,
  acciones,
  tamano = 'normal',
  className,
}: PropiedadesEncabezadoPagina) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="max-w-2xl space-y-2 sm:flex-1 sm:basis-80">
        {antetitulo ? (
          <p className="text-etiqueta font-semibold text-acento-texto uppercase">{antetitulo}</p>
        ) : null}
        <h1
          className={cn(
            'font-titulo font-semibold text-texto',
            tamano === 'grande' ? 'text-titulo sm:text-display' : 'text-titulo',
          )}
        >
          {titulo}
        </h1>
        {descripcion ? (
          <div className="text-cuerpo text-pretty text-texto-suave">{descripcion}</div>
        ) : null}
      </div>
      {acciones ? <div className="flex shrink-0 flex-wrap gap-3">{acciones}</div> : null}
    </header>
  );
}
