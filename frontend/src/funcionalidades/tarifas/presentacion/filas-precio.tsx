export interface FilaPrecio {
  readonly texto: string;
  readonly valor: string;
  /** El resultado de las de arriba. */
  readonly total?: boolean;
}

/** Una cuenta ya hecha: qué es a la izquierda y cuánto vale a la derecha. */
export function FilasPrecio({
  titulo,
  etiqueta = titulo,
  filas,
}: {
  readonly titulo: string;
  /** Cómo se llama la lista para el lector de pantalla. */
  readonly etiqueta?: string;
  readonly filas: readonly FilaPrecio[];
}) {
  return (
    <div className="space-y-1 border-t border-borde pt-3">
      <p className="text-detalle font-medium">{titulo}</p>
      <ul aria-label={etiqueta} className="text-detalle">
        {filas.map(({ texto, valor, total }) => (
          <li key={texto} className="flex items-baseline justify-between gap-2 py-0.5">
            <span className={total ? 'min-w-0 font-semibold' : 'min-w-0 text-texto-suave'}>
              {texto}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{valor}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
