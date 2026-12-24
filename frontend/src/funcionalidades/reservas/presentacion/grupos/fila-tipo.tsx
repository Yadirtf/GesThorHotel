import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Contador } from '@/compartido/ui/contador';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { conPlan } from '../../dominio/cotizacion';
import { type Eleccion, type Linea, maximoDe, noAlcanza } from '../../dominio/lineas-grupo';
import type { PlanOfrecido } from '../../dominio/planes';
import { textoLibres } from '../textos-precio';
import { textoHabitaciones } from './textos-grupo';

interface PropiedadesFila {
  readonly linea: Linea;
  readonly plan: PlanOfrecido | null;
  /** Entre todos los tipos, para no pasar del tope por envío. */
  readonly elegidas: number;
  /** Se preguntó cuánto vale y no hubo respuesta. */
  readonly sinPrecio: boolean;
  readonly alCambiar: (eleccion: Eleccion) => void;
}

/** Un tipo: cuántas se quieren, cuántas personas en cada una y lo que vale cada una así. */
export function FilaTipo({ linea, plan, elegidas, sinPrecio, alCambiar }: PropiedadesFila) {
  const { nombre, capacidad, libres, personas } = linea;
  return (
    <li className="space-y-3 rounded-control border border-borde-control bg-superficie p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="font-semibold break-words">{nombre}</p>
          <p className="text-texto-suave">
            Hasta {textoPersonas(capacidad)} · {textoLibres(libres)}
          </p>
        </div>
        <PrecioDeCada {...{ linea, plan, sinPrecio }} />
      </div>
      <Contadores {...{ linea, elegidas, alCambiar }} />
      {noAlcanza(linea) ? (
        <NoAlcanzan
          linea={linea}
          alAjustar={() => {
            alCambiar({ cuantas: libres, personas });
          }}
        />
      ) : null}
    </li>
  );
}

function Contadores({
  linea,
  elegidas,
  alCambiar,
}: Pick<PropiedadesFila, 'linea' | 'elegidas' | 'alCambiar'>) {
  const { nombre, capacidad, cuantas, personas } = linea;
  return (
    <>
      <Contador
        etiqueta="Habitaciones"
        de={nombre}
        cantidad={cuantas}
        maximo={maximoDe(linea, elegidas)}
        alCambiar={(n) => {
          alCambiar({ cuantas: n, personas });
        }}
      />
      {cuantas > 0 && capacidad > 1 ? (
        <Contador
          etiqueta="Personas en cada una"
          de={nombre}
          cantidad={personas}
          minimo={1}
          maximo={capacidad}
          alCambiar={(n) => {
            alCambiar({ cuantas, personas: n });
          }}
        />
      ) : null}
      {cuantas > 1 && capacidad > 1 ? (
        <p className="text-detalle text-texto-suave">
          ¿Alguna con otro número de personas? Agrégala después al grupo.
        </p>
      ) : null}
    </>
  );
}

function PrecioDeCada({
  linea: { cotizada, personas },
  plan,
  sinPrecio,
}: Pick<PropiedadesFila, 'linea' | 'plan' | 'sinPrecio'>) {
  const elPrecio = cotizada && (conPlan(cotizada, plan) ?? cotizada).total;
  return (
    <p className="tabular-nums">
      {elPrecio ? (
        <>
          <span className="font-semibold">{textoDinero(elPrecio)}</span>{' '}
          <span className="text-detalle text-texto-suave">
            cada una, con {textoPersonas(personas)}
          </span>
        </>
      ) : (
        <span className="text-texto-suave">
          {sinPrecio ? 'Sin precio por ahora' : 'Calculando el precio…'}
        </span>
      )}
    </p>
  );
}

function NoAlcanzan({
  linea: { libres, cuantas },
  alAjustar,
}: {
  readonly linea: Linea;
  readonly alAjustar: () => void;
}) {
  return (
    <Aviso
      tono="advertencia"
      titulo={`Ya no alcanzan: ${textoLibres(libres).toLowerCase()} y elegiste ${cuantas}`}
    >
      <Boton variante="secundario" onClick={alAjustar}>
        Ajustar a {textoHabitaciones(libres)}
      </Boton>
    </Aviso>
  );
}
