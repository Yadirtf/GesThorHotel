import { cn } from './cn';

/**
 * Qué parte es de un todo, solo como dibujo: la cifra va siempre escrita al lado. SVG con atributos y no
 * style={{width}}: nada de estilos en línea, por la CSP.
 */
export function BarraProporcion({
  parte,
  entero,
  className,
  color = 'fill-primario',
}: {
  readonly parte: number;
  readonly entero: number;
  readonly className?: string;
  readonly color?: string;
}) {
  const ancho = Math.min(100, Math.max(0, Math.round((parte / Math.max(entero, 1)) * 100)));
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      className={cn('rounded-full', className)}
    >
      <rect width="100" height="6" className="fill-superficie-alterna" />
      <rect width={ancho} height="6" className={color} />
    </svg>
  );
}
