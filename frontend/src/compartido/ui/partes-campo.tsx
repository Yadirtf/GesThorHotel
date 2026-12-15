import type { ReactNode } from 'react';

import { cn } from './cn';
import { Icono } from './iconos';

/**
 * Piezas comunes a todo control de formulario (texto, lista, reto): la misma etiqueta, la misma ayuda,
 * el mismo error y el mismo aspecto. Así un campo nuevo no puede verse distinto a los demás.
 */

/** Aspecto del control: borde que se oscurece al pasar, anillo suave y borde primario al enfocar. */
export function clasesControl(conError: boolean): string {
  return cn(
    'min-h-(--altura-control) w-full min-w-0 rounded-control border bg-superficie text-(length:--texto-control) text-texto shadow-reposo',
    'transition-[border-color,box-shadow] duration-150 ease-salida placeholder:text-texto-suave',
    'focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-superficie-alterna disabled:text-texto-suave',
    conError
      ? 'border-peligro shadow-[0_0_0_1px_var(--peligro)] focus-visible:shadow-[0_0_0_1px_var(--peligro),0_0_0_5px_color-mix(in_srgb,var(--peligro)_18%,transparent)]'
      : 'border-borde-control hover:border-texto-suave focus-visible:border-primario focus-visible:shadow-[0_0_0_1px_var(--primario),0_0_0_5px_color-mix(in_srgb,var(--primario)_18%,transparent)]',
  );
}

export function EtiquetaCampo({
  htmlFor,
  id,
  children,
  requerido = false,
}: {
  readonly htmlFor?: string;
  readonly id?: string;
  readonly children: ReactNode;
  readonly requerido?: boolean | undefined;
}) {
  const clases = 'text-(length:--texto-control) font-medium text-texto';
  const contenido = (
    <>
      {children}
      {requerido ? <span className="font-normal text-texto-suave"> (obligatorio)</span> : null}
    </>
  );
  return htmlFor ? (
    <label htmlFor={htmlFor} className={clases}>
      {contenido}
    </label>
  ) : (
    <p id={id} className={clases}>
      {contenido}
    </p>
  );
}

export function AyudaCampo({
  id,
  viva = false,
  children,
}: {
  readonly id: string;
  readonly viva?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <p id={id} aria-live={viva ? 'polite' : undefined} className="text-detalle text-texto-suave">
      {children}
    </p>
  );
}

/** Error del campo: icono más texto (nunca solo color) y entrada suave para que se note sin asustar. */
export function ErrorCampo({
  id,
  children,
}: {
  readonly id: string;
  readonly children: ReactNode;
}) {
  return (
    <p
      id={id}
      className="flex animate-aparecer items-start gap-1.5 text-detalle font-medium text-peligro-texto"
    >
      <Icono nombre="error" className="mt-px size-[1.15em]" />
      <span>{children}</span>
    </p>
  );
}

/** Une los id de ayuda y error que existan para aria-describedby. */
export function describir(
  ...ids: readonly (string | null | false | undefined)[]
): string | undefined {
  const unidos = ids.filter(Boolean).join(' ');
  return unidos || undefined;
}
