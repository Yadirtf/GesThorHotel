import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { OpcionesDetalladas } from '@/compartido/ui/opciones-detalladas';

import { estaLlena, MAXIMO_POR_CLASE, planesDe } from '../dominio/clase-plan';
import type { Plan } from '../dominio/planes';
import { ConTarifas, type TarifasListas } from './con-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { MarcoFormulario } from './marco-formulario';
import { reglaPlan } from './textos-planes';
import { useFormularioTarifas } from './use-formulario-tarifas';
import { useConvenio } from './use-tarifas';
import { ConvenioSinLeer } from './convenio-sin-leer';

export interface PropiedadesPaginaConvenio {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  readonly companiaId: string;
  readonly empresa: string;
  readonly enlaceVolver: ReactNode;
  readonly enlaceNuevoPlan: ReactNode;
  /** Se acaba de crear para ella: queda elegido, falta guardarlo. */
  readonly planCreado: string | undefined;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (queda: Plan | null) => void;
}

const TITULO = 'Tarifa de convenio';
const NINGUNA = 'ninguna';

/** Qué tarifa de convenio tiene una empresa en la sede: una o ninguna (#92). */
export function PaginaConvenio(propiedades: PropiedadesPaginaConvenio) {
  const { sede, companiaId, enlaceVolver } = propiedades;
  const convenio = useConvenio(sede.sedeId, companiaId);
  // Se empieza con lo que diga la API ahora, no con lo guardado hace rato.
  const [inicial, setInicial] = useState<Plan | null | undefined>(undefined);
  if (inicial === undefined && convenio.isFetchedAfterMount && convenio.data?.ok) {
    setInicial(convenio.data.valor);
  }
  return (
    <ConTarifas sedeId={sede.sedeId} titulo={TITULO} enlaceVolver={enlaceVolver} alDia>
      {(listas) =>
        inicial === undefined ? (
          <ConvenioSinLeer convenio={convenio} titulo={TITULO} enlaceVolver={enlaceVolver} />
        ) : (
          <Contenido {...propiedades} {...listas} inicial={inicial} />
        )
      }
    </ConTarifas>
  );
}

type PropiedadesContenido = PropiedadesPaginaConvenio &
  TarifasListas & { readonly inicial: Plan | null };

/** Lo elegido y su envío. El plan recién creado para ella llega elegido, sin guardar. */
function useElegirConvenio({
  sede,
  companiaId,
  planCreado,
  tarifas,
  inicial,
  alPendiente,
  alTerminar,
}: PropiedadesContenido) {
  const casos = useCasosTarifas();
  const planes = planesDe(tarifas.planes, 'convenio');
  const creado = planes.find(({ planId }) => planId === planCreado);
  const formulario = useFormularioTarifas<{ readonly planId: string }, Plan | null>({
    sedeId: sede.sedeId,
    inicial: () => ({ planId: inicial?.planId ?? NINGUNA }),
    validar: () => ({}),
    guardar: ({ planId }) => casos.cambiarConvenio(companiaId, planId === NINGUNA ? null : planId),
    alGuardar: alTerminar,
    alPendiente,
  });
  const { escrito, cambiar } = formulario;
  const elegir = (planId: string) => {
    cambiar(() => ({ planId }), []);
  };
  const elegirCreado = useEffectEvent(() => {
    if (creado) elegir(creado.planId);
  });
  // Como si se hubiera tocado: así cuenta como pendiente y avisa al salir sin guardar.
  useEffect(() => {
    elegirCreado();
  }, []);
  return {
    planes,
    formulario,
    elegir,
    porGuardar: creado && escrito.planId === creado.planId ? creado : null,
  };
}

function Contenido(propiedades: PropiedadesContenido) {
  const { sede, empresa, enlaceVolver, enlaceNuevoPlan, tarifas } = propiedades;
  const { planes, formulario, elegir, porGuardar } = useElegirConvenio(propiedades);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={empresa}
        titulo={TITULO}
        descripcion={`Cómo se le cobra en ${sede.nombre}. Lo que ya reservó no cambia.`}
      />
      {planes.length === 0 ? (
        <EstadoVacio
          nivel={2}
          icono="etiqueta"
          titulo="Aún no hay planes de convenio"
          descripcion="Crea uno, por ejemplo Corporativo con 10 % de descuento. Sirve para esta empresa y para las demás que quieras."
          accion={enlaceNuevoPlan}
        />
      ) : (
        <MarcoFormulario etiqueta={TITULO} formulario={formulario} textoBoton="Guardar">
          {porGuardar ? (
            <Aviso tono="exito" titulo={`Creaste ${porGuardar.nombre}`}>
              Falta guardar para que {empresa} lo tenga.
            </Aviso>
          ) : null}
          <ElegirConvenio planes={planes} elegido={formulario.escrito.planId} alElegir={elegir} />
          {estaLlena(tarifas.planes, 'convenio') ? (
            <p className="text-texto-suave">
              Ya tienes {MAXIMO_POR_CLASE.convenio} planes de convenio, el máximo. Archiva uno en
              Tarifas para crear otro.
            </p>
          ) : (
            enlaceNuevoPlan
          )}
        </MarcoFormulario>
      )}
    </>
  );
}

function ElegirConvenio({
  planes,
  elegido,
  alElegir,
}: {
  readonly planes: readonly Plan[];
  readonly elegido: string;
  readonly alElegir: (planId: string) => void;
}) {
  return (
    <OpcionesDetalladas
      titulo="¿Con cuál se le vende?"
      // Si archivaron el que tenía, se empieza sin ninguno.
      elegida={planes.some(({ planId }) => planId === elegido) ? elegido : NINGUNA}
      alElegir={alElegir}
      opciones={[
        { valor: NINGUNA, titulo: 'Sin convenio', detalle: 'Se le cobra como a todos' },
        ...planes.map((plan) => ({
          valor: plan.planId,
          titulo: plan.nombre,
          detalle: `${reglaPlan(plan)}${plan.noReembolsable ? ' · No reembolsable' : ''}`,
        })),
      ]}
    />
  );
}
