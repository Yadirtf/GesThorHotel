import type { Fecha } from '@gesthor/dominio';

import type { GrupoCuadricula, Posicion } from '../dominio/cuadricula';
import { type DiasCuadricula, FilaHabitacion } from './fila-habitacion';

/** Un piso o un tipo con sus habitaciones. Lo que está lejos de la vista no se dibuja. */
export const GrupoFilas = ({
  grupo: { nombre, filas },
  enfocada,
  tipos,
  dias,
  hoy,
}: {
  readonly grupo: GrupoCuadricula;
  readonly enfocada: Posicion | null;
  /** El nombre de cada tipo de habitación. */
  readonly tipos: ReadonlyMap<string, string>;
  readonly dias: DiasCuadricula;
  readonly hoy: Fecha;
}) => (
  <div
    role="rowgroup"
    aria-label={nombre}
    className="[contain-intrinsic-size:auto_30rem] [content-visibility:auto]"
  >
    <div role="row" className="border-t border-borde bg-superficie-alterna first:border-t-0">
      <div role="rowheader" className="px-3 py-1.5 text-detalle font-semibold">
        {nombre}
      </div>
    </div>
    {filas.map((fila) => (
      <FilaHabitacion
        key={fila.habitacion.habitacionId}
        fila={fila}
        enfocada={enfocada?.fila === fila.indice ? enfocada.celda : null}
        tipo={tipos.get(fila.habitacion.tipoId) ?? ''}
        {...{ dias, hoy }}
      />
    ))}
  </div>
);
