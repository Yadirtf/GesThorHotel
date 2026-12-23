import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { type PrecioNoche, type Tramo, tramosDe } from '../dominio/precio-por-personas';
import type { NocheLeida } from '../dominio/precios-escritos';
import { type FilaPrecio, FilasPrecio } from './filas-precio';
import { textoTramo } from './textos-personas';

const FILAS = 8;

const aFila = (tramo: Tramo): FilaPrecio => ({
  texto: textoTramo(tramo),
  valor: textoDinero(tramo.precio),
});

/** Todas si son pocas; si no, las primeras, cuánto sube por persona y la habitación llena. */
function filasDe(tramos: readonly Tramo[], { porPersonas }: PrecioNoche): readonly FilaPrecio[] {
  const adicional = porPersonas?.adicional;
  if (tramos.length <= FILAS || !adicional) return tramos.map(aFila);
  const [vistas, resto] = [tramos.slice(0, FILAS - 3), tramos.slice(FILAS - 3, -1)];
  const medio = { desde: resto[0]?.desde ?? 0, hasta: resto.at(-1)?.hasta ?? 0 };
  return [
    ...vistas.map(aFila),
    { texto: textoTramo(medio), valor: `+ ${textoDinero(adicional.precio)} por cada una` },
    ...tramos.slice(-1).map(aFila),
  ];
}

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
        {incompleta
          ? 'Con los valores completos, aquí verás cuánto se cobra.'
          : 'Escribe el precio y aquí verás cuánto se cobra.'}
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
    <FilasPrecio
      titulo={titulo}
      etiqueta={`${titulo}: ${nombre}`}
      filas={filasDe(tramos, mostrada)}
    />
  );
}
