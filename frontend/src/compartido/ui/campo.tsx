import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

import { cn } from './cn';
import { AyudaCampo, clasesControl, describir, ErrorCampo, EtiquetaCampo } from './partes-campo';

export interface PropiedadesCampo extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  readonly etiqueta: string;
  readonly ayuda?: string;
  /** Mensaje de error ya validado; si existe, el campo queda marcado como inválido. */
  readonly error?: string | undefined;
  /** Si la ayuda cambia mientras se escribe, el lector de pantalla la anuncia sin interrumpir. */
  readonly ayudaViva?: boolean;
  /** Control junto al campo (por ejemplo, "Mostrar" en una contraseña). */
  readonly accesorio?: ReactNode;
  /** Signo dentro del control, antes del texto («$»). Decorativo: la etiqueta ya dice qué es. */
  readonly prefijo?: string;
}

/**
 * Campo de texto con etiqueta visible siempre asociada, ayuda y error enlazados
 * con aria-describedby. Crece con la densidad "guiada".
 */
export function Campo({
  etiqueta,
  ayuda,
  ayudaViva = false,
  error,
  accesorio,
  prefijo,
  className,
  required,
  ...resto
}: PropiedadesCampo) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <EtiquetaCampo htmlFor={id} requerido={required}>
        {etiqueta}
      </EtiquetaCampo>
      <div className="flex flex-wrap gap-2">
        <div className="relative flex min-w-0 flex-1 basis-48">
          {prefijo ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-(length:--texto-control) text-texto-suave"
            >
              {prefijo}
            </span>
          ) : null}
          <input
            id={id}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={describir(ayuda && idAyuda, error && idError)}
            className={cn(clasesControl(Boolean(error)), 'px-3.5', prefijo && 'pl-8')}
            {...resto}
          />
        </div>
        {accesorio}
      </div>
      {ayuda ? (
        <AyudaCampo id={idAyuda} viva={ayudaViva}>
          {ayuda}
        </AyudaCampo>
      ) : null}
      {error ? <ErrorCampo id={idError}>{error}</ErrorCampo> : null}
    </div>
  );
}
