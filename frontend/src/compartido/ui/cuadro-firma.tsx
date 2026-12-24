import { ALTO_FIRMA, ANCHO_FIRMA, caben } from '../dominio/trazos';
import { cn } from './cn';
import { PROPIEDADES_LIENZO, TrazosDeFirma } from './dibujo-firma';
import type { TrazoEnCurso } from './use-trazo';

const RENGLON = ALTO_FIRMA * 0.78;
const MARGEN = ANCHO_FIRMA * 0.06;

/** Donde se firma con el dedo. Quien no puede dibujar escribe su nombre: esa salida la pone quien lo usa. */
export function CuadroFirma({
  trazo: { trazos, gestos },
  etiqueta,
  bloqueado,
}: {
  readonly trazo: TrazoEnCurso;
  readonly etiqueta: string;
  readonly bloqueado: boolean;
}) {
  return (
    <div>
      <svg
        {...PROPIEDADES_LIENZO}
        role="img"
        aria-label={`${etiqueta}. ${trazos.length > 0 ? 'Ya tiene trazos.' : 'Está vacío.'}`}
        className={cn(
          // En una pantalla baja cabe entero: tocarlo dibuja, y no dejaría desplazarse.
          'block aspect-2/1 w-full max-w-[min(32rem,150dvh)] touch-none rounded-control border-2 border-dashed border-borde-control bg-superficie text-texto select-none',
          bloqueado ? 'opacity-70' : 'cursor-crosshair',
        )}
        {...(bloqueado ? {} : gestos)}
      >
        <path
          d={`M${MARGEN} ${RENGLON}H${ANCHO_FIRMA - MARGEN}`}
          strokeWidth={2}
          className="text-borde-control"
          stroke="currentColor"
        />
        <TrazosDeFirma trazos={trazos} />
      </svg>
      <p role="status" className="mt-2 text-texto-suave empty:hidden">
        {caben(trazos) ? '' : 'Ya no cabe más. Guárdela, o bórrela y empiece de nuevo.'}
      </p>
    </div>
  );
}
