import { type ReactNode, useState } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { Plan } from '../dominio/planes';
import {
  type AjustesEscritos,
  CAMPOS_AJUSTES,
  escribirAjustes,
  leerAjustes,
} from '../dominio/validar-plan';
import { ArchivarPlan } from './archivar-plan';
import { CamposAjustes } from './campos-ajustes';
import { ConTarifas, type TarifasListas } from './con-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { MarcoFormulario } from './marco-formulario';
import { useFormularioTarifas } from './use-formulario-tarifas';

export interface PropiedadesPaginaPlan {
  readonly sedeId: string;
  readonly planId: string;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (hecho: string) => void;
}

export function PaginaPlan(propiedades: PropiedadesPaginaPlan) {
  const { sedeId, enlaceVolver } = propiedades;
  return (
    <ConTarifas sedeId={sedeId} titulo="Plan" enlaceVolver={enlaceVolver} alDia>
      {(listas) => <Contenido {...propiedades} {...listas} />}
    </ConTarifas>
  );
}

function Contenido(propiedades: PropiedadesPaginaPlan & TarifasListas) {
  const { sedeId, planId, enlaceVolver, alTerminar, tarifas } = propiedades;
  // El plan con el que se abrió: al archivarlo, la pantalla no dice «no está» justo antes de volver.
  const [previo] = useState(() => tarifas.planes.find((p) => p.planId === planId));
  if (!previo) {
    return (
      <EstadoVacio
        nivel={1}
        icono="etiqueta"
        titulo="Ese plan no está activo en esta sede"
        descripcion="Vuelve a las tarifas para ver los que hay."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo="Plan"
        titulo={previo.nombre}
        descripcion={`${previo.convenio ? 'Solo para empresas con convenio. ' : ''}${previo.noReembolsable ? 'No reembolsable.' : 'Se cancela según las políticas de la sede.'} Los cambios valen para las reservas nuevas.`}
      />
      <Formulario {...propiedades} previo={previo} />
      <ArchivarPlan sedeId={sedeId} plan={previo} alTerminar={alTerminar} />
    </>
  );
}

function Formulario({
  sedeId,
  tarifas,
  tipos,
  previo,
  alPendiente,
  alTerminar,
}: PropiedadesPaginaPlan & TarifasListas & { readonly previo: Plan }) {
  const casos = useCasosTarifas();
  const formulario = useFormularioTarifas<AjustesEscritos, Plan>({
    sedeId,
    inicial: () => escribirAjustes(previo),
    validar: (escritos) => {
      const leidos = leerAjustes(escritos);
      return leidos.ok ? {} : leidos.error;
    },
    guardar: (escritos) => casos.ajustarPlan(previo.planId, escritos),
    alGuardar: ({ nombre }) => {
      alTerminar(`Guardaste el plan ${nombre}`);
    },
    alPendiente,
  });
  const { escrito, errores, cambiar, alSalir } = formulario;
  return (
    <MarcoFormulario etiqueta="Datos del plan" formulario={formulario} textoBoton="Guardar cambios">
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
    </MarcoFormulario>
  );
}
