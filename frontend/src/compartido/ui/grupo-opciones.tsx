import { useId } from 'react';

import { GrupoCampos, type PropiedadesGrupoCampos } from './grupo-campos';

export interface PropiedadesGrupoOpciones<V extends string> extends Omit<
  PropiedadesGrupoCampos,
  'children'
> {
  readonly opciones: readonly { readonly valor: V; readonly texto: string }[];
  /** null: aún no se elige. No se elige por la persona. */
  readonly elegida: V | null;
  readonly alElegir: (valor: V) => void;
}

/** Una sola respuesta entre pocas (dos a cuatro), todas a la vista: radios nativos con forma de ficha. */
export function GrupoOpciones<V extends string>({
  opciones,
  elegida,
  alElegir,
  ...grupo
}: PropiedadesGrupoOpciones<V>) {
  const nombre = useId();
  return (
    <GrupoCampos {...grupo}>
      <div className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col">
        {opciones.map(({ valor, texto }) => (
          <label
            key={valor}
            className="flex min-h-(--altura-control) cursor-pointer items-center gap-3 rounded-control border border-borde-control bg-superficie px-3 py-2 text-texto has-checked:border-primario has-checked:bg-superficie-alterna"
          >
            <input
              type="radio"
              name={nombre}
              value={valor}
              checked={elegida === valor}
              className="size-5 shrink-0 cursor-pointer accent-primario"
              onChange={() => {
                alElegir(valor);
              }}
            />
            {texto}
          </label>
        ))}
      </div>
    </GrupoCampos>
  );
}
