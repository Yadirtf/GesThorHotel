import { type ReactNode, useState } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import { claseDe, estaLlena, MAXIMO_POR_CLASE, textoLlena } from '../dominio/clase-plan';
import type { Plan } from '../dominio/planes';
import type { Campos, Tarifas } from '../dominio/tarifas';
import { CAMPOS_AJUSTES, type PlanEscrito, validarPlan } from '../dominio/validar-plan';
import { CamposAjustes } from './campos-ajustes';
import { AlCancelar, AQuienSeOfrece, CampoNombre } from './campos-plan';
import { ConTarifas, type TarifasListas } from './con-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { MarcoFormulario } from './marco-formulario';
import { useFormularioTarifas } from './use-formulario-tarifas';

export interface PropiedadesPaginaNuevoPlan {
  readonly sedeId: string;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  /** Se vino a crearlo para ponérselo a una empresa. */
  readonly paraEmpresa?: boolean;
  readonly alTerminar: (hecho: string, plan: Plan) => void;
}

const TITULO = 'Crear un plan';
const VACIO = { nombre: '', suplemento: '', descuento: '', noReembolsable: false };

export function PaginaNuevoPlan(propiedades: PropiedadesPaginaNuevoPlan) {
  const { sedeId, enlaceVolver } = propiedades;
  return (
    <ConTarifas sedeId={sedeId} titulo={TITULO} enlaceVolver={enlaceVolver} alDia>
      {(listas) => <Contenido {...propiedades} {...listas} />}
    </ConTarifas>
  );
}

function Contenido(propiedades: PropiedadesPaginaNuevoPlan & TarifasListas) {
  const { enlaceVolver, tarifas } = propiedades;
  // Con los que había al abrir: al crear el último posible, la pantalla no dice «máximo» justo antes de volver.
  const [llenos] = useState(
    estaLlena(tarifas.planes, 'todos') && estaLlena(tarifas.planes, 'convenio'),
  );
  if (llenos) {
    return (
      <EstadoVacio
        nivel={1}
        icono="etiqueta"
        titulo={`Ya tienes ${MAXIMO_POR_CLASE.todos + MAXIMO_POR_CLASE.convenio} planes, el máximo`}
        descripcion="Archiva uno para crear otro."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo="Tarifas"
        titulo={TITULO}
        descripcion="Otra forma de cobrar la misma noche."
      />
      <Formulario {...propiedades} />
    </>
  );
}

/** Sin contarlo a él: al reintentar ya puede estar en la lista. */
function erroresDelPlan(escrito: PlanEscrito, { planes }: Tarifas, planId: string): Campos {
  const leido = validarPlan(
    escrito,
    planes.filter((p) => p.planId !== planId),
  );
  return leido.ok ? {} : leido.error;
}

/** Uno de convenio no sirve hasta que alguna empresa lo tenga. */
const textoCreado = ({ nombre, convenio }: Plan): string =>
  `Creaste el plan ${nombre}${convenio ? '. Ponlo en la ficha de cada empresa que lo tenga' : ''}`;

type PropiedadesFormulario = PropiedadesPaginaNuevoPlan & TarifasListas;

/** Lo escrito y su envío. */
function useNuevoPlan({
  sedeId,
  tarifas,
  paraEmpresa = false,
  alPendiente,
  alTerminar,
}: PropiedadesFormulario) {
  const casos = useCasosTarifas();
  // El id se genera una vez: tocar el botón dos veces no crea dos.
  const [planId] = useState(() => crypto.randomUUID());
  // Si ya no caben más para todos, se empieza por los de convenio.
  const [convenio] = useState(paraEmpresa || estaLlena(tarifas.planes, 'todos'));
  return useFormularioTarifas<PlanEscrito, Plan>({
    sedeId,
    inicial: () => ({ ...VACIO, convenio }),
    validar: (escrito) => erroresDelPlan(escrito, tarifas, planId),
    guardar: (escrito) => casos.crearPlan(planId, escrito, tarifas),
    alGuardar: (plan) => {
      alTerminar(textoCreado(plan), plan);
    },
    alPendiente,
  });
}

function Formulario(propiedades: PropiedadesFormulario) {
  const { tarifas, tipos } = propiedades;
  const formulario = useNuevoPlan(propiedades);
  const { escrito, errores, cambiar, alSalir } = formulario;
  const clase = claseDe(escrito);
  // Los que había al abrir: al crear el último posible no se dice «máximo» justo antes de volver.
  const [otros] = useState(tarifas.planes);
  return (
    <MarcoFormulario etiqueta="Datos del plan" formulario={formulario} textoBoton="Crear plan">
      <AQuienSeOfrece
        clase={clase}
        error={
          // Se dice antes de llenar lo demás.
          errores.convenio ?? (estaLlena(otros, clase) ? textoLlena(clase) : undefined)
        }
        alCambiar={(clase) => {
          cambiar((antes) => ({ ...antes, convenio: clase === 'convenio' }), ['convenio']);
        }}
      />
      <CampoNombre
        clase={clase}
        nombre={escrito.nombre}
        error={errores.nombre}
        alCambiar={(nombre) => {
          cambiar((antes) => ({ ...antes, nombre }), ['nombre', 'noReembolsable']);
        }}
        alSalir={() => {
          alSalir(['nombre']);
        }}
      />
      <CamposAjustes
        {...{ tarifas, tipos, errores }}
        escritos={escrito}
        alCambiar={(ajuste) => {
          cambiar((antes) => ({ ...antes, ...ajuste }), CAMPOS_AJUSTES);
        }}
        alSalir={(campo) => {
          alSalir([campo]);
        }}
      />
      <AlCancelar
        noReembolsable={escrito.noReembolsable}
        error={errores.noReembolsable}
        alCambiar={(noReembolsable) => {
          cambiar((antes) => ({ ...antes, noReembolsable }), ['noReembolsable']);
        }}
      />
      <p className="text-texto-suave">
        El nombre, la cancelación y a quién se le ofrece no se cambian después: tendrías que
        archivar el plan y crear otro.
      </p>
    </MarcoFormulario>
  );
}
