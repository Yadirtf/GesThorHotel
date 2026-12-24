import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { type ClasePlan, estaLlena, MAXIMO_POR_CLASE, planesDe } from '../dominio/clase-plan';
import type { Plan } from '../dominio/planes';
import { reglaPlan } from './textos-planes';

const CLASES: readonly ClasePlan[] = ['todos', 'convenio'];
const NOMBRE: Readonly<Record<ClasePlan, string>> = {
  todos: 'planes para todos',
  convenio: 'planes de convenio',
};

export interface EnlacesPlanes {
  readonly enlaceNuevoPlan: ReactNode;
  readonly enlacePlan: (plan: Plan) => ReactNode;
}

/** Las otras formas de cobrar la misma noche, para ofrecerlas al reservar (#79). */
export function ListaPlanes({
  planes,
  enlaceNuevoPlan,
  enlacePlan,
}: EnlacesPlanes & { readonly planes: readonly Plan[] }) {
  const llenas = CLASES.filter((clase) => estaLlena(planes, clase));
  // Los de todos primero: son los que más se usan.
  const enOrden = CLASES.flatMap((clase) => planesDe(planes, clase));
  return (
    <section aria-labelledby="titulo-planes" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-planes" className="font-titulo text-subtitulo font-semibold">
          Planes
        </h2>
        {planes.length > 0 && llenas.length < CLASES.length ? enlaceNuevoPlan : null}
      </div>
      {planes.length > 0 ? (
        <ListaFichas etiqueta="Planes">
          {enOrden.map((plan) => (
            <Ficha
              key={plan.planId}
              titulo={plan.nombre}
              detalles={[
                reglaPlan(plan),
                ...(plan.convenio ? ['Solo para empresas con convenio'] : []),
                ...(plan.noReembolsable
                  ? ['No reembolsable: quien cancela paga el 20\u00a0%']
                  : []),
              ]}
              accion={enlacePlan(plan)}
            />
          ))}
        </ListaFichas>
      ) : (
        <EstadoVacio
          nivel={3}
          icono="etiqueta"
          titulo="Aún no hay planes"
          descripcion="Con desayuno, media pensión o no reembolsable: otra forma de cobrar la misma noche, para ofrecerla al reservar."
          accion={enlaceNuevoPlan}
        />
      )}
      {llenas.map((clase) => (
        <p key={clase} className="text-texto-suave">
          Ya tienes {MAXIMO_POR_CLASE[clase]} {NOMBRE[clase]}, el máximo. Archiva uno para crear
          otro.
        </p>
      ))}
    </section>
  );
}
