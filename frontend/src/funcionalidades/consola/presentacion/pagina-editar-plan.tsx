import { LIMITES_OFERTA } from '@gesthor/catalogo';
import { type ReactNode, useState } from 'react';

import { Casilla } from '@/compartido/ui/casilla';
import { cifrasDeDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import {
  conPlan,
  type EstadoOferta,
  PLAN_VACIO,
  type PlanDelFormulario,
} from '../dominio/oferta-editable';
import { CampoModulos } from './campo-modulos';
import { CamposPrecioPlan, CampoTexto } from './campos-plan';
import { ConOferta } from './con-oferta';
import { useCasosConsola } from './contexto-consola';
import { MarcoFormulario } from './marco-formulario';
import { QuitarPlan } from './quitar-plan';
import { estaEnCamino } from './textos-consola';
import { useFormularioConsola } from './use-formulario-consola';

export interface PropiedadesPaginaEditarPlan {
  /** undefined: uno nuevo. */
  readonly planId: string | undefined;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (hecho: string) => void;
}

/** Crear o editar un plan del borrador (#219). */
export function PaginaEditarPlan(propiedades: PropiedadesPaginaEditarPlan) {
  return (
    <>
      {propiedades.enlaceVolver}
      <ConOferta>{(estado) => <Contenido {...propiedades} estado={estado} />}</ConOferta>
    </>
  );
}

type ConEstado = PropiedadesPaginaEditarPlan & { readonly estado: EstadoOferta };

function Contenido({ planId, estado, ...resto }: ConEstado) {
  // Con lo que había al abrir: al quitarlo, la pantalla no dice «no está» justo antes de volver.
  const [{ previo, lleno }] = useState(() => ({
    previo: estado.borrador.planes.find((p) => p.planId === planId),
    lleno: estado.borrador.planes.length >= LIMITES_OFERTA.planes,
  }));
  if (planId === undefined ? lleno : !previo) {
    return (
      <EstadoVacio
        nivel={1}
        icono="etiqueta"
        titulo={
          lleno && planId === undefined
            ? `Ya tienes ${LIMITES_OFERTA.planes} planes, el máximo`
            : 'Ese plan ya no está en el borrador'
        }
        descripcion="Vuelve a la lista para ver los que hay."
      />
    );
  }
  return (
    <>
      <EncabezadoPagina
        antetitulo="Planes y precios"
        titulo={previo ? `Editar ${previo.nombre}` : 'Crear un plan'}
        descripcion="El nombre, la frase y los dos precios son obligatorios."
      />
      <Formulario
        {...resto}
        planId={planId}
        estado={estado}
        inicial={
          previo
            ? {
                ...previo,
                precioHabitacion: cifrasDeDinero(previo.precioHabitacion),
                minimoSede: cifrasDeDinero(previo.minimoSede),
              }
            : PLAN_VACIO
        }
      />
      {previo ? <QuitarPlan plan={previo} estado={estado} alTerminar={resto.alTerminar} /> : null}
    </>
  );
}

function Formulario({
  planId,
  estado,
  inicial: { nombre, frase, precioHabitacion, minimoSede, modulos, recomendado },
  alPendiente,
  alTerminar,
}: Omit<ConEstado, 'enlaceVolver'> & { readonly inicial: PlanDelFormulario }) {
  const casos = useCasosConsola();
  // Se genera una vez: tocar el botón dos veces no crea dos.
  const [id] = useState(() => planId ?? crypto.randomUUID());
  const formulario = useFormularioConsola<PlanDelFormulario>({
    estado,
    inicial: () => ({ nombre, frase, precioHabitacion, minimoSede, modulos, recomendado }),
    validar: (escrito) => {
      const leido = conPlan(estado.borrador, id, escrito);
      return leido.ok ? {} : leido.error;
    },
    guardar: (alAbrir, escrito) => casos.guardarPlan(alAbrir, id, escrito),
    guardarEncima: (alAbrir, escrito) => casos.guardarPlanEncima(alAbrir, id, escrito),
    alGuardar: (escrito) => {
      alTerminar(`Guardaste ${escrito.nombre.trim()} en el borrador`);
    },
    alPendiente,
  });
  const { escrito, errores, cambiar } = formulario;
  return (
    <MarcoFormulario etiqueta="Datos del plan" formulario={formulario}>
      <CampoTexto formulario={formulario} campo="nombre" etiqueta="Nombre" />
      <CampoTexto
        formulario={formulario}
        campo="frase"
        etiqueta="Frase"
        ayuda="Para quién es o qué resuelve, en una línea."
      />
      <CamposPrecioPlan formulario={formulario} estado={estado} planId={id} />
      <CampoModulos
        elegidos={escrito.modulos}
        error={errores.modulos}
        alCambiar={(nuevos) => {
          cambiar((antes) => ({ ...antes, modulos: nuevos }), ['modulos']);
        }}
      />
      <div>
        <Casilla
          etiqueta="Recomendar este plan"
          checked={escrito.recomendado}
          onChange={(e) => {
            const si = e.target.checked;
            cambiar((antes) => ({ ...antes, recomendado: si }), ['recomendado']);
          }}
        />
        <p aria-live="polite" className="text-detalle text-texto-suave">
          {escrito.recomendado && estaEnCamino(escrito)
            ? 'Trae módulos en camino: así no podrás publicar. Recomienda otro.'
            : 'Sale elegido al abrir Arma tu plan. Solo puede haber uno.'}
        </p>
      </div>
    </MarcoFormulario>
  );
}
