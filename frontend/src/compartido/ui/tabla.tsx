import type { ReactNode } from 'react';

import { cn } from './cn';

export interface ColumnaTabla<T> {
  readonly clave: string;
  readonly encabezado: string;
  readonly celda: (fila: T) => ReactNode;
  /** Números y dinero a la derecha para comparar cifras. */
  readonly alinear?: 'inicio' | 'fin';
}

export interface PropiedadesTabla<T> {
  /** Título accesible (caption). Con `tituloOculto` solo lo oyen los lectores de pantalla. */
  readonly titulo: string;
  readonly tituloOculto?: boolean;
  readonly columnas: readonly ColumnaTabla<T>[];
  readonly filas: readonly T[];
  readonly claveFila: (fila: T) => string;
  readonly vacia?: ReactNode;
}

/**
 * Tabla de datos semántica (caption, th con scope). El contenedor es enfocable para
 * desplazarla con el teclado cuando no cabe en pantallas pequeñas.
 */
export function Tabla<T>({
  titulo,
  tituloOculto,
  columnas,
  filas,
  claveFila,
  vacia,
}: PropiedadesTabla<T>) {
  const alineacion = (columna: ColumnaTabla<T>) =>
    columna.alinear === 'fin' ? 'text-right' : 'text-left';
  return (
    <div
      role="region"
      aria-label={titulo}
      tabIndex={0}
      className="overflow-x-auto rounded-xl border border-borde"
    >
      <table className="w-full border-collapse bg-superficie text-(length:--texto-control)">
        <caption className={cn('p-3 text-left font-semibold', tituloOculto && 'sr-only')}>
          {titulo}
        </caption>
        <thead className="bg-superficie-alterna">
          <tr>
            {columnas.map((columna) => (
              <th
                key={columna.clave}
                scope="col"
                className={cn('px-3 py-2 font-semibold', alineacion(columna))}
              >
                {columna.encabezado}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 ? (
            <tr>
              <td colSpan={columnas.length} className="px-3 py-6 text-center text-texto-suave">
                {vacia ?? 'No hay datos para mostrar.'}
              </td>
            </tr>
          ) : (
            filas.map((fila) => (
              <tr key={claveFila(fila)} className="border-t border-borde">
                {columnas.map((columna) => (
                  <td key={columna.clave} className={cn('px-3 py-2', alineacion(columna))}>
                    {columna.celda(fila)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
