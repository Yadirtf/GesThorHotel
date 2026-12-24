import type { ReactNode } from 'react';

import { ALTO_FIRMA, ANCHO_FIRMA, comoCamino, type Trazos } from '../dominio/trazos';

/** Los trazos de una firma, a la medida de donde se pongan. */
export const TrazosDeFirma = ({ trazos }: { readonly trazos: Trazos }): ReactNode =>
  trazos.map((trazo, i) => (
    // El orden de los trazos no cambia: solo se agregan al final.
    <path key={i} d={comoCamino(trazo)} />
  ));

export const PROPIEDADES_LIENZO = {
  viewBox: `0 0 ${ANCHO_FIRMA} ${ALTO_FIRMA}`,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Una firma ya hecha, para verla. */
export const DibujoFirma = ({
  trazos,
  nombre,
}: {
  readonly trazos: Trazos;
  /** De quién es, para el lector de pantalla. */
  readonly nombre: string;
}) => (
  <svg
    {...PROPIEDADES_LIENZO}
    role="img"
    aria-label={`Firma de ${nombre}`}
    className="block aspect-2/1 w-full max-w-md rounded-control border border-borde bg-superficie text-texto"
  >
    <TrazosDeFirma trazos={trazos} />
  </svg>
);
