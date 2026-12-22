import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { type PrecioNoche, type Tramo, tramosDe } from '../dominio/precio-por-personas';
import type { NocheLeida } from '../dominio/precios-escritos';
import { textoTramo } from './textos-personas';

const FILAS = 5;

/** Todas si son pocas; si no, las primeras y la habitación llena. */
const aLaVista = (tramos: readonly Tramo[]): readonly Tramo[] =>
  tramos.length <= FILAS ? tramos : [...tramos.slice(0, FILAS - 1), ...tramos.slice(-1)];

/** La cuenta ya hecha, para no descubrir en el mostrador que se configuró otra cosa. */
export function VistaPreviaPrecio({
  nombre,
  capacidad,
  leido: { noche, errores },
  normal,
}: {
  readonly nombre: string;
  readonly capacidad: number;
  readonly leido: NocheLeida;
  /** Lo que se cobra si se deja vacío, en una temporada. */
  readonly normal?: PrecioNoche | null | undefined;
}) {
  const mostrada = noche ?? normal;
  const incompleta = Object.keys(errores).length > 0;
  if (!mostrada || incompleta) {
    return (
      <p className="text-detalle text-texto-suave">
        {incompleta ? 'Completa los valores' : 'Escribe el precio'} y aquí verás cuánto se cobra.
      </p>
    );
  }
  const tramos = tramosDe(mostrada, capacidad);
  if (noche && tramos.length === 1) {
    return (
      <p className="text-detalle text-texto-suave">
        Por ahora cuesta lo mismo con 1 o más personas.
      </p>
    );
  }
  const titulo = noche ? 'Así se cobra' : 'Vacío, sigue el normal';
  return (
    <div className="space-y-1 border-t border-borde pt-3">
      <p className="text-detalle font-medium">{titulo}</p>
      <ul aria-label={`${titulo}: ${nombre}`} className="text-detalle">
        {aLaVista(tramos).map((tramo) => (
          <li key={tramo.desde} className="flex items-baseline justify-between gap-4 py-0.5">
            <span className="min-w-0 text-texto-suave">{textoTramo(tramo)}</span>
            <span className="shrink-0 font-semibold tabular-nums">{textoDinero(tramo.precio)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
