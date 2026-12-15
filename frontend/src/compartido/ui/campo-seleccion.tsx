import { useId, type SelectHTMLAttributes } from 'react';

import { cn } from './cn';

export interface OpcionSeleccion {
  readonly valor: string;
  readonly texto: string;
}

export interface PropiedadesCampoSeleccion extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'id' | 'children'
> {
  readonly etiqueta: string;
  readonly opciones: readonly OpcionSeleccion[];
  /** Primera opción, vacía, que invita a elegir (por ejemplo, "Elige el departamento"). */
  readonly indicacion: string;
  readonly ayuda?: string | undefined;
  /** Mensaje de error ya validado; si existe, el campo queda marcado como inválido. */
  readonly error?: string | undefined;
  /** Si la ayuda cambia según lo elegido, el lector de pantalla la anuncia sin interrumpir. */
  readonly ayudaViva?: boolean;
}

/**
 * Lista desplegable nativa con la misma etiqueta, ayuda y error que `Campo`. Nativa a propósito:
 * en el celular abre el selector del sistema, y en el escritorio se salta a una opción tecleando
 * sus primeras letras.
 */
export function CampoSeleccion({
  etiqueta,
  opciones,
  indicacion,
  ayuda,
  ayudaViva = false,
  error,
  className,
  required,
  ...resto
}: PropiedadesCampoSeleccion) {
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
      <select
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor || undefined}
        className={cn(
          'min-h-(--altura-control) w-full min-w-0 truncate rounded-lg border bg-superficie pr-8 pl-3 text-(length:--texto-control) text-texto disabled:text-texto-suave',
          error ? 'border-2 border-peligro' : 'border-borde-control',
        )}
        {...resto}
      >
        <option value="">{indicacion}</option>
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.texto}
          </option>
        ))}
      </select>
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
