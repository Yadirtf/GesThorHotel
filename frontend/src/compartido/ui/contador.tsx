import { useId } from 'react';

import { cn } from './cn';
import { Icono, type NombreIcono } from './iconos';

export interface PropiedadesContador {
  readonly etiqueta: string;
  /** De qué, si a la vista ya lo dice lo que está encima: solo para el lector de pantalla. */
  readonly de?: string;
  readonly cantidad: number;
  readonly minimo?: number;
  readonly maximo: number;
  readonly alCambiar: (cantidad: number) => void;
  readonly className?: string;
}

/**
 * Cantidad pequeña que se ajusta con el pulgar, sin abrir el teclado: menos, valor y más. Al llegar a un límite
 * el botón sigue enfocable (aria-disabled): quien usa teclado no pierde el lugar.
 */
export function Contador({
  etiqueta,
  de,
  cantidad,
  minimo = 0,
  maximo,
  alCambiar,
  className,
}: PropiedadesContador) {
  const id = useId();
  const boton = (icono: NombreIcono, verbo: string, nuevo: number) => {
    // Si el máximo bajó de lo que ya había, quitar sigue sirviendo.
    const enLimite = nuevo < cantidad ? nuevo < minimo : nuevo > maximo;
    return (
      <button
        type="button"
        aria-label={`${verbo}: ${etiqueta}${de ? `, ${de}` : ''}`}
        aria-disabled={enLimite || undefined}
        onClick={() => {
          if (!enLimite) alCambiar(nuevo);
        }}
        className="grid size-(--altura-control) shrink-0 cursor-pointer place-items-center rounded-control border border-borde-control bg-superficie text-texto transition-colors hover:bg-superficie-alterna aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
      >
        <Icono nombre={icono} />
      </button>
    );
  };
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cn(
        'flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1',
        className,
      )}
    >
      <span id={id} className="min-w-28 flex-1 text-texto">
        {etiqueta}
        {de ? <span className="sr-only">, {de}</span> : null}
      </span>
      <span className="ml-auto flex items-center gap-1">
        {boton('menos', 'Quitar', cantidad - 1)}
        <output
          aria-live="polite"
          className={cn(
            'w-9 text-center font-semibold tabular-nums',
            cantidad === 0 && 'font-normal text-texto-suave',
          )}
        >
          {cantidad}
        </output>
        {boton('mas', 'Agregar', cantidad + 1)}
      </span>
    </div>
  );
}
