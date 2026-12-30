import { cn } from './cn';

/** Lo que no ha pasado va en contorno, y lo que va a medias en contorno con relleno claro: no solo cambia el color. */
type Tramo = 'pasado' | 'con-por-venir' | 'por-venir';
const TRAMOS = [
  ['pasado', 'Ya pasó', 'fill-primario', 'bg-primario'],
  [
    ...(['con-por-venir', 'Incluye días por venir'] as const),
    ...([
      'fill-primario/40 stroke-primario stroke-2',
      'border-2 border-primario bg-primario/40',
    ] as const),
  ],
  [
    ...(['por-venir', 'Ya vendido'] as const),
    ...(['fill-superficie-alterna stroke-primario stroke-2', 'border-2 border-primario'] as const),
  ],
] as const;

export interface ColumnaGrafica {
  readonly clave: string;
  readonly parte: number;
  /** 0: no hay con qué comparar y queda un hueco, que no es lo mismo que cero. */
  readonly entero: number;
  readonly tramo: Tramo;
}

const PASO = 10;
const ANCHO = 7;

/**
 * Columnas de 0 a 100 %, solo como dibujo: lo mismo va siempre escrito al lado. SVG con atributos y no
 * style={{height}}: nada de estilos en línea, por la CSP. Los textos van fuera, porque el dibujo se estira.
 */
export function GraficaColumnas({
  columnas,
  primera,
  ultima,
}: {
  readonly columnas: readonly ColumnaGrafica[];
  /** Lo que se lee bajo la primera y la última columna. */
  readonly primera: string;
  readonly ultima: string;
}) {
  const presentes = TRAMOS.filter(([tramo]) => columnas.some((c) => c.tramo === tramo));
  return (
    <div aria-hidden="true" className="space-y-2">
      <div className="flex gap-2">
        <div className="flex h-32 flex-col justify-between text-right text-detalle text-texto-suave tabular-nums sm:h-40">
          <span>100&nbsp;%</span>
          <span>50&nbsp;%</span>
          <span>0&nbsp;%</span>
        </div>
        <svg
          viewBox={`0 0 ${columnas.length * PASO} 100`}
          preserveAspectRatio="none"
          className="h-32 min-w-0 flex-1 border-y border-borde sm:h-40"
        >
          {columnas.map((columna, i) => (
            <Columna key={columna.clave} {...columna} x={i * PASO + (PASO - ANCHO) / 2} />
          ))}
        </svg>
      </div>
      <div className="flex justify-between gap-4 pl-14 text-detalle text-texto-suave">
        <span>{primera}</span>
        <span className="text-right">{ultima}</span>
      </div>
      {presentes.length > 1 ? (
        <p className="flex flex-wrap gap-x-5 gap-y-1 pl-14 text-detalle text-texto-suave">
          {presentes.map(([tramo, texto, , muestra]) => (
            <Muestra key={tramo} className={muestra}>
              {texto}
            </Muestra>
          ))}
        </p>
      ) : null}
    </div>
  );
}

function Columna({ parte, entero, tramo, x }: ColumnaGrafica & { readonly x: number }) {
  if (entero <= 0) return null;
  const alto = Math.min(100, Math.max(1, Math.round((parte / entero) * 100)));
  return (
    <rect
      x={x}
      y={100 - alto}
      width={ANCHO}
      height={alto}
      vectorEffect="non-scaling-stroke"
      // El cero es una línea en el piso, igual en todos los tramos.
      className={parte > 0 ? TRAMOS.find(([t]) => t === tramo)?.[2] : 'fill-borde-control'}
    />
  );
}

function Muestra({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn('size-3 rounded-sm', className)} />
      {children}
    </span>
  );
}
