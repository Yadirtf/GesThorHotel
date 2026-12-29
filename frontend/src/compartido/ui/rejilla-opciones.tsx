import { type ReactNode, useId, useState } from 'react';

import { Boton } from './boton';
import { cn } from './cn';
import { GrupoCampos, type PropiedadesGrupoCampos } from './grupo-campos';

export interface OpcionDeRejilla {
  readonly valor: string;
  readonly texto: string;
  /** Lo que se ve alrededor y el lector de pantalla no sabe: de qué tipo es, cuánto vale, cómo está. */
  readonly descripcion: string;
  readonly insignia?: ReactNode;
}
export interface GrupoDeRejilla {
  readonly clave: string;
  readonly titulo: string;
  readonly detalle?: string;
  /** Lo que se compara entre grupos, a la derecha: el precio. */
  readonly dato?: string;
  readonly opciones: readonly OpcionDeRejilla[];
}

const A_LA_VISTA = 9;

/** Una sola respuesta entre muchas cortas (números de habitación), por grupos: las flechas las recorren todas. */
export function RejillaOpciones({
  grupos,
  completa = false,
  elegida,
  alElegir,
  ...campo
}: Omit<PropiedadesGrupoCampos, 'children'> & {
  readonly grupos: readonly GrupoDeRejilla[];
  /** Sin plegar ninguna: ya se pidió verlas todas. */
  readonly completa?: boolean;
  readonly elegida: string | null;
  readonly alElegir: (valor: string) => void;
}) {
  const nombre = useId();
  return (
    <GrupoCampos {...campo}>
      <div className="space-y-5">
        {grupos.map((grupo) => (
          <Grupo key={grupo.clave} {...{ grupo, completa, nombre, elegida, alElegir }} />
        ))}
      </div>
    </GrupoCampos>
  );
}

function Grupo({
  grupo: { titulo, detalle, dato, opciones },
  completa,
  nombre,
  elegida,
  alElegir,
}: {
  readonly grupo: GrupoDeRejilla;
  readonly completa: boolean;
  readonly nombre: string;
  readonly elegida: string | null;
  readonly alElegir: (valor: string) => void;
}) {
  const [todas, setTodas] = useState(false);
  const visibles =
    todas || completa
      ? opciones
      : opciones.filter(({ valor }, i) => i < A_LA_VISTA || valor === elegida);
  const plegar = todas ? 'Ver menos' : `Ver las ${String(opciones.length)}`;
  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between gap-x-4">
        <span className="min-w-0">
          <span className="font-semibold">{titulo}</span>
          {detalle ? <span className="text-texto-suave"> · {detalle}</span> : null}
        </span>
        {dato ? <span className="shrink-0 font-semibold tabular-nums">{dato}</span> : null}
      </p>
      <div
        className={cn(
          'grid gap-2',
          visibles.some(({ insignia }) => Boolean(insignia))
            ? 'grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))]'
            : 'grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))]',
        )}
      >
        {visibles.map((opcion) => (
          <Opcion
            key={opcion.valor}
            {...{ opcion, nombre, alElegir }}
            elegida={elegida === opcion.valor}
          />
        ))}
      </div>
      {!completa && opciones.length > A_LA_VISTA ? (
        <Boton
          variante="fantasma"
          aria-expanded={todas}
          aria-label={`${plegar} de ${titulo}`}
          onClick={() => {
            setTodas(!todas);
          }}
        >
          {plegar}
        </Boton>
      ) : null}
    </div>
  );
}

const Opcion = ({
  opcion: { valor, texto, descripcion, insignia },
  nombre,
  elegida,
  alElegir,
}: {
  readonly opcion: OpcionDeRejilla;
  readonly nombre: string;
  readonly elegida: boolean;
  readonly alElegir: (valor: string) => void;
}) => (
  <label className="flex min-h-(--altura-control) cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 rounded-control border border-borde-control bg-superficie px-2.5 py-2 has-checked:border-primario has-checked:bg-superficie-alterna">
    <input
      type="radio"
      name={nombre}
      value={valor}
      checked={elegida}
      className="size-5 shrink-0 cursor-pointer accent-primario"
      onChange={() => {
        alElegir(valor);
      }}
    />
    <span className="font-semibold tabular-nums">{texto}</span>
    <span className="sr-only">, {descripcion}</span>
    {insignia ? <span aria-hidden="true">{insignia}</span> : null}
  </label>
);
