import { useId, type ReactNode } from 'react';

import { cn } from './cn';
import { AyudaCampo, describir, ErrorCampo } from './partes-campo';

export interface PropiedadesGrupoCampos {
  readonly titulo: string;
  /** Solo para el lector de pantalla, si a la vista ya lo dice lo que está encima. */
  readonly tituloOculto?: boolean;
  readonly ayuda?: string;
  readonly error?: string | undefined;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Varios controles que responden una sola pregunta (qué camas tiene, qué incluye): un fieldset con su legend,
 * que el lector de pantalla lee al entrar. Si hay error, el grupo entero puede tomar el foco.
 */
export function GrupoCampos({
  titulo,
  tituloOculto,
  ayuda,
  error,
  children,
  className,
}: PropiedadesGrupoCampos) {
  const id = useId();
  return (
    <fieldset
      aria-describedby={describir(ayuda && `${id}-ayuda`, error && `${id}-error`)}
      {...(error ? { 'data-invalido': '', tabIndex: -1 } : {})}
      className={cn('min-w-0 space-y-3 rounded-control', className)}
    >
      <legend
        className={
          tituloOculto ? 'sr-only' : 'text-(length:--texto-control) font-medium text-texto'
        }
      >
        {titulo}
      </legend>
      {ayuda ? <AyudaCampo id={`${id}-ayuda`}>{ayuda}</AyudaCampo> : null}
      {children}
      {error ? <ErrorCampo id={`${id}-error`}>{error}</ErrorCampo> : null}
    </fieldset>
  );
}
