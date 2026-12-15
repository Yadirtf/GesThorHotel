import { useId, type ReactNode } from 'react';

import { cn } from './cn';

export interface PropiedadesSeccionFormulario {
  readonly titulo: string;
  /** Una frase que explica para qué se piden estos datos: reduce dudas y abandonos. */
  readonly descripcion?: ReactNode;
  /** Número de la sección en formularios largos ("1", "2"...): da sensación de avance. */
  readonly numero?: number;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Grupo de campos relacionados: role="group" nombrado por su título (un h2, para saltar entre secciones
 * con el lector de pantalla) y descrito por su frase. No usa fieldset porque la legend no puede vivir
 * dentro de la rejilla. Se adapta al espacio que tiene, no a la pantalla:
 * en un contenedor ancho pone el título a la izquierda y los campos a la derecha; en uno angosto,
 * el título arriba. Así sirve igual en una página de ajustes que en una columna de registro.
 */
export function SeccionFormulario({
  titulo,
  descripcion,
  numero,
  children,
  className,
}: PropiedadesSeccionFormulario) {
  const id = useId();
  return (
    <div className={cn('@container', className)}>
      <div
        role="group"
        aria-labelledby={`${id}-titulo`}
        aria-describedby={descripcion ? `${id}-descripcion` : undefined}
        className="grid gap-x-10 gap-y-5 @3xl:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]"
      >
        <div className="space-y-1.5">
          <h2
            id={`${id}-titulo`}
            className="flex items-center gap-3 font-titulo text-subtitulo font-semibold text-texto"
          >
            {numero !== undefined ? (
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-primario font-sans text-detalle font-semibold text-sobre-primario tabular-nums"
              >
                {numero}
              </span>
            ) : null}
            {titulo}
          </h2>
          {descripcion ? (
            <p id={`${id}-descripcion`} className="text-detalle text-texto-suave">
              {descripcion}
            </p>
          ) : null}
        </div>
        <div className="space-y-5">{children}</div>
      </div>
    </div>
  );
}

/** Pone dos o tres campos cortos lado a lado cuando hay espacio (departamento y ciudad, fechas). */
export function FilaCampos({ children }: { readonly children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid gap-5 @md:grid-cols-2">{children}</div>
    </div>
  );
}
