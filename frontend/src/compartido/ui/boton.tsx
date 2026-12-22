import type { ButtonHTMLAttributes, Ref } from 'react';

import { cn } from './cn';
import { Icono } from './iconos';

export type VarianteBoton = 'primario' | 'secundario' | 'peligro' | 'fantasma';

export interface PropiedadesBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variante?: VarianteBoton;
  /** Para darle el foco desde quien lo muestra. */
  readonly ref?: Ref<HTMLButtonElement>;
  /**
   * Muestra un indicador giratorio e ignora nuevos toques (ni onClick ni envío del formulario) sin quitar el
   * foco (aria-disabled, no disabled):
   * quien usa lector de pantalla sigue en el botón y oye el texto nuevo ("Guardando…").
   */
  readonly cargando?: boolean;
}

/** Clases de cada variante; también las usa un enlace que debe verse como botón. */
export const estilosVarianteBoton: Record<VarianteBoton, string> = {
  primario:
    'bg-primario text-sobre-primario shadow-elevada hover:bg-primario-hover active:translate-y-px',
  secundario:
    'border border-borde-control bg-superficie text-texto shadow-reposo hover:border-texto-suave hover:bg-superficie-alterna active:translate-y-px',
  peligro: 'bg-peligro text-sobre-peligro shadow-elevada hover:opacity-90 active:translate-y-px',
  fantasma: 'bg-transparent text-texto hover:bg-superficie-alterna',
};

/** Forma común a botones y enlaces-botón: alto del control, radio y transición. */
export const clasesBaseBoton =
  'inline-flex min-h-(--altura-control) items-center justify-center gap-2 rounded-control px-(--relleno-control) text-(length:--texto-control) font-semibold whitespace-nowrap transition-[background-color,border-color,box-shadow,transform,opacity] duration-150 ease-salida select-none';

/** Botón base. Su altura y texto crecen en la densidad "guiada". */
export function Boton({
  variante = 'primario',
  cargando = false,
  className,
  type = 'button',
  children,
  onClick,
  ...resto
}: PropiedadesBoton) {
  return (
    <button
      type={type}
      aria-busy={cargando || undefined}
      className={cn(
        clasesBaseBoton,
        'disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-80',
        estilosVarianteBoton[variante],
        className,
      )}
      {...resto}
      // Después de resto: quien llama no puede anular el bloqueo con aria-disabled={false}.
      {...(cargando ? { 'aria-disabled': true } : {})}
      onClick={(evento) => {
        // Mientras carga, el toque no hace nada: ni el manejador ni el envío del formulario.
        if (cargando) {
          evento.preventDefault();
          return;
        }
        onClick?.(evento);
      }}
    >
      {cargando ? <Icono nombre="cargando" className="motion-safe:animate-spin" /> : null}
      {children}
    </button>
  );
}
