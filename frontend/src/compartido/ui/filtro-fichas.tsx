import { useId } from 'react';

export interface OpcionFiltro {
  readonly valor: string;
  readonly texto: string;
  /** Cuántas hay, si el filtro es también un resumen. */
  readonly cantidad?: number;
}

/** Filtro que puede ser también resumen: cada ficha dice cuántas hay. Radios nativos: con las flechas se pasa de una a otra. */
export function FiltroFichas({
  etiqueta,
  opciones,
  elegida,
  alElegir,
}: {
  readonly etiqueta: string;
  readonly opciones: readonly OpcionFiltro[];
  readonly elegida: string;
  readonly alElegir: (valor: string) => void;
}) {
  const nombre = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{etiqueta}</legend>
      <div className="flex flex-wrap gap-2">
        {opciones.map(({ valor, texto, cantidad }) => (
          <label
            key={valor}
            className="relative inline-flex min-h-(--altura-control) cursor-pointer items-center gap-2 rounded-full border border-borde-control bg-superficie px-3.5 text-texto transition-colors hover:border-texto-suave has-checked:border-primario has-checked:bg-primario has-checked:text-sobre-primario has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primario"
          >
            <input
              type="radio"
              name={nombre}
              value={valor}
              checked={elegida === valor}
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={() => {
                alElegir(valor);
              }}
            />
            {texto}{' '}
            {cantidad === undefined ? null : (
              <strong className="font-semibold tabular-nums">{cantidad}</strong>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
