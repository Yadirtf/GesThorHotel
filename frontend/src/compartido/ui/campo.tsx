import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

import { cn } from './cn';

export interface PropiedadesCampo extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  readonly etiqueta: string;
  readonly ayuda?: string;
  /** Mensaje de error ya validado; si existe, el campo queda marcado como inválido. */
  readonly error?: string | undefined;
  /** Si la ayuda cambia mientras se escribe, el lector de pantalla la anuncia sin interrumpir. */
  readonly ayudaViva?: boolean;
  /** Control junto al campo (por ejemplo, "Mostrar" en una contraseña). */
  readonly accesorio?: ReactNode;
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
  className,
  required,
  ...resto
}: PropiedadesCampo) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ');
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-(length:--texto-control) font-semibold text-texto">
        {etiqueta}
        {required ? <span className="text-texto-suave"> (obligatorio)</span> : null}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={descritoPor || undefined}
          className={cn(
            'min-h-(--altura-control) w-full min-w-0 flex-1 basis-48 rounded-lg border bg-superficie px-3 text-(length:--texto-control) text-texto',
            error ? 'border-2 border-peligro' : 'border-borde-control',
          )}
          {...resto}
        />
        {accesorio}
      </div>
      {ayuda ? (
        <p
          id={idAyuda}
          aria-live={ayudaViva ? 'polite' : undefined}
          className="text-sm text-texto-suave"
        >
          {ayuda}
        </p>
      ) : null}
      {error ? (
        <p id={idError} className="text-sm font-medium text-peligro-texto">
          <span aria-hidden="true">■ </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}
