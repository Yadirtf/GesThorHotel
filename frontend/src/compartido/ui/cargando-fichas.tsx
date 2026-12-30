import { cn } from './cn';
import { Esqueleto } from './esqueleto';

/** Mientras carga: la forma de lo que vendrá (fichas o tarjetas), para que nada salte al llegar. */
export function CargandoFichas({
  etiqueta,
  cantidad = 3,
  alto = 'h-28',
  className,
}: {
  readonly etiqueta: string;
  readonly cantidad?: number;
  readonly alto?: string;
  /** Las columnas de lo que vendrá, si no es una sola. */
  readonly className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label={etiqueta}
      role="status"
      className={cn('grid grid-cols-1 gap-3', className)}
    >
      {Array.from({ length: cantidad }, (_, i) => (
        <Esqueleto key={i} className={`${alto} rounded-tarjeta`} />
      ))}
    </div>
  );
}
