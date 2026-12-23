import { LIMITES_OFERTA, type PlanOferta } from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { MoverPlan, type useOrden } from './mover-plan';
import { estaEnCamino, listaModulos, textoPrecio } from './textos-consola';

export interface EnlacesPlanes {
  readonly enlaceNuevo: ReactNode;
  readonly enlaceEditar: (plan: PlanOferta) => ReactNode;
}

export function ListaPlanes({
  planes,
  orden,
  enlaceNuevo,
  enlaceEditar,
}: EnlacesPlanes & {
  readonly planes: readonly PlanOferta[];
  readonly orden: ReturnType<typeof useOrden>;
}) {
  const caben = planes.length < LIMITES_OFERTA.planes;
  return (
    <section aria-labelledby="titulo-planes" className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-planes" className="font-titulo text-subtitulo font-semibold">
          Planes
        </h2>
        {planes.length > 0 && caben ? enlaceNuevo : null}
      </div>
      {planes.length === 0 ? (
        <EstadoVacio
          nivel={3}
          icono="etiqueta"
          titulo="No hay planes"
          descripcion="Crea uno para poder publicar."
          accion={enlaceNuevo}
        />
      ) : (
        <ListaFichas etiqueta="Planes, en el orden en que los ven los hoteles">
          {planes.map((plan, i) => (
            <FichaPlan
              key={plan.planId}
              plan={plan}
              accion={
                <>
                  {planes.length > 1 ? (
                    <MoverPlan
                      plan={plan}
                      lugar={i}
                      esUltimo={i === planes.length - 1}
                      orden={orden}
                    />
                  ) : null}
                  {enlaceEditar(plan)}
                </>
              }
            />
          ))}
        </ListaFichas>
      )}
      {caben ? null : (
        <p className="text-texto-suave">
          Ya tienes {LIMITES_OFERTA.planes} planes, el máximo. Quita uno para crear otro.
        </p>
      )}
    </section>
  );
}

function Insignias({ plan }: { readonly plan: PlanOferta }) {
  return (
    <>
      {plan.recomendado ? <InsigniaEstado tono="exito">Recomendado</InsigniaEstado> : null}
      {estaEnCamino(plan) ? (
        <InsigniaEstado tono="neutro" icono="reloj">
          En camino
        </InsigniaEstado>
      ) : null}
    </>
  );
}

function FichaPlan({ plan, accion }: { readonly plan: PlanOferta; readonly accion: ReactNode }) {
  const trae = plan.modulos.length > 0 ? [`Trae además ${listaModulos(plan.modulos)}`] : [];
  return (
    <Ficha
      titulo={plan.nombre}
      insignias={<Insignias plan={plan} />}
      detalles={[plan.frase, textoPrecio(plan), ...trae]}
      accion={accion}
    />
  );
}
