import { encode } from 'uqr';

import { cn } from './cn';

export interface PropiedadesCodigoQr {
  readonly texto: string;
  /** Qué representa, para el lector de pantalla. */
  readonly etiqueta: string;
  readonly className?: string;
}

/**
 * Código QR en SVG, oscuro sobre claro en los dos temas (las cámaras leen mal el invertido) y con el margen
 * blanco que piden los lectores. Se dibuja aquí: el texto (un secreto) nunca sale del navegador.
 */
export function CodigoQr({ texto, etiqueta, className }: PropiedadesCodigoQr) {
  const { data, size } = encode(texto, { ecc: 'M', border: 4 });
  const trazo = data
    .flatMap((fila, y) => fila.map((oscuro, x) => (oscuro ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      role="img"
      aria-label={etiqueta}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={cn('aspect-square w-full max-w-56 rounded-control bg-white', className)}
    >
      <path d={trazo} fill="#000" />
    </svg>
  );
}
