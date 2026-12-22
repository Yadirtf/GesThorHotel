import { useId, type SelectHTMLAttributes } from 'react';

import { cn } from './cn';
import { Icono } from './iconos';
import { AyudaCampo, clasesControl, describir, ErrorCampo, EtiquetaCampo } from './partes-campo';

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
  /** Primera opción, vacía, que invita a elegir (por ejemplo, "Elige el departamento"). Sin ella, siempre hay algo elegido. */
  readonly indicacion?: string;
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
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <EtiquetaCampo htmlFor={id} requerido={required}>
        {etiqueta}
      </EtiquetaCampo>
      <div className="relative">
        <select
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describir(ayuda && idAyuda, error && idError)}
          className={cn(clasesControl(Boolean(error)), 'appearance-none truncate pr-10 pl-3.5')}
          {...resto}
        >
          {indicacion === undefined ? null : <option value="">{indicacion}</option>}
          {opciones.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.texto}
            </option>
          ))}
        </select>
        <Icono
          nombre="abajo"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-texto-suave"
        />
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
