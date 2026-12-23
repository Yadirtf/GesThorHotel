import { type ReactNode, useId } from 'react';

import { GrupoCampos, type PropiedadesGrupoCampos } from './grupo-campos';

export interface OpcionDetallada {
  readonly valor: string;
  readonly titulo: string;
  readonly detalle?: ReactNode;
  /** Lo que se compara entre opciones, a la derecha: el precio. */
  readonly dato?: ReactNode;
  readonly detalleDato?: ReactNode;
  /** Junto al título: «Recomendado», «En camino». */
  readonly insignia?: ReactNode;
  /** Se muestra para compararla, pero no se puede elegir. */
  readonly deshabilitada?: boolean;
}

/** Una sola respuesta entre varias que hay que comparar: radios nativos, una ficha por renglón. */
export function OpcionesDetalladas({
  opciones,
  elegida,
  alElegir,
  ...grupo
}: Omit<PropiedadesGrupoCampos, 'children'> & {
  readonly opciones: readonly OpcionDetallada[];
  readonly elegida: string | null;
  readonly alElegir: (valor: string) => void;
}) {
  const nombre = useId();
  return (
    <GrupoCampos {...grupo}>
      <div className="@container grid gap-3">
        {opciones.map(({ valor, titulo, detalle, dato, detalleDato, insignia, deshabilitada }) => (
          <label
            key={valor}
            className="flex min-h-(--altura-control) cursor-pointer items-start gap-3 rounded-control border border-borde-control bg-superficie px-3 py-3 text-texto has-checked:border-primario has-checked:bg-superficie-alterna has-disabled:cursor-default has-disabled:border-dashed"
          >
            <input
              type="radio"
              name={nombre}
              value={valor}
              checked={elegida === valor}
              disabled={deshabilitada}
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primario disabled:cursor-default"
              onChange={() => {
                alElegir(valor);
              }}
            />
            <span className="flex min-w-0 flex-1 flex-col justify-between gap-x-4 gap-y-1 @md:flex-row">
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                  <span className="min-w-0 break-words">{titulo}</span>
                  {insignia}
                </span>
                {detalle ? <span className="block text-texto-suave">{detalle}</span> : null}
              </span>
              {dato ? (
                <span className="@md:text-right">
                  <span className="block font-semibold tabular-nums">{dato}</span>
                  {detalleDato ? (
                    <span className="block text-detalle text-texto-suave">{detalleDato}</span>
                  ) : null}
                </span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </GrupoCampos>
  );
}
