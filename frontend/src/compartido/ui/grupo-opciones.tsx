import { useId } from 'react';

import { cn } from './cn';
import { GrupoCampos, type PropiedadesGrupoCampos } from './grupo-campos';

export interface PropiedadesGrupoOpciones<V extends string> extends Omit<
  PropiedadesGrupoCampos,
  'children'
> {
  readonly opciones: readonly { readonly valor: V; readonly texto: string }[];
  /** null: aún no se elige. No se elige por la persona. */
  readonly elegida: V | null;
  readonly alElegir: (valor: V) => void;
  /** De a dos por fila en vez de todas en una: para cuatro o cinco dentro de un diálogo. */
  readonly enDos?: boolean;
  /** Una por fila: para textos que no caben de a dos en un celular. */
  readonly enLista?: boolean;
}

/** Una sola respuesta entre pocas (dos a cinco), todas a la vista: radios nativos con forma de ficha. */
export function GrupoOpciones<V extends string>({
  opciones,
  elegida,
  alElegir,
  enDos = false,
  enLista = false,
  ...grupo
}: PropiedadesGrupoOpciones<V>) {
  const nombre = useId();
  return (
    <GrupoCampos {...grupo}>
      <div
        className={cn(
          'grid',
          enLista && 'gap-2',
          enDos && 'gap-2 min-[22rem]:grid-cols-[auto_auto]',
          !enLista && !enDos && 'gap-3 sm:auto-cols-fr sm:grid-flow-col',
        )}
      >
        {opciones.map(({ valor, texto }) => (
          <label
            key={valor}
            className={cn(
              'flex min-h-(--altura-control) cursor-pointer items-center rounded-control border border-borde-control bg-superficie px-3 py-2 text-texto has-checked:border-primario has-checked:bg-superficie-alterna',
              enDos ? 'gap-2' : 'gap-3',
            )}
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
