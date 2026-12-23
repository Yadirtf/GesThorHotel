import { type ReactNode, useState } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import { MAXIMO_PLANES, type Plan } from '../dominio/planes';
import { CAMPOS_AJUSTES, type PlanEscrito, validarPlan } from '../dominio/validar-plan';
import { CamposAjustes } from './campos-ajustes';
import { ConTarifas, type TarifasListas } from './con-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { MarcoFormulario } from './marco-formulario';
import { useFormularioTarifas } from './use-formulario-tarifas';

export interface PropiedadesPaginaNuevoPlan {
  readonly sedeId: string;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (hecho: string) => void;
}

const TITULO = 'Crear un plan';
const VACIO: PlanEscrito = { nombre: '', suplemento: '', descuento: '', noReembolsable: false };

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
  const [llenos] = useState(tarifas.planes.length >= MAXIMO_PLANES);
  if (llenos) {
    return (
      <EstadoVacio
        nivel={1}
        icono="etiqueta"
        titulo={`Ya tienes ${MAXIMO_PLANES} planes, el máximo`}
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
        descripcion="Otra forma de cobrar la misma noche. Recepción la elige al reservar."
      />
      <Formulario {...propiedades} />
    </>
  );
}

function Formulario({
  sedeId,
  tarifas,
  tipos,
  alPendiente,
  alTerminar,
}: PropiedadesPaginaNuevoPlan & TarifasListas) {
  const casos = useCasosTarifas();
  // El id se genera una vez: tocar el botón dos veces no crea dos.
  const [planId] = useState(() => crypto.randomUUID());
  const formulario = useFormularioTarifas<PlanEscrito, Plan>({
    sedeId,
    inicial: () => VACIO,
    validar: (escrito) => {
      const otros = tarifas.planes.filter((p) => p.planId !== planId);
      const leido = validarPlan(escrito, otros);
      return leido.ok ? {} : leido.error;
    },
    guardar: (escrito) => casos.crearPlan(planId, escrito, tarifas),
    alGuardar: ({ nombre }) => {
      alTerminar(`Creaste el plan ${nombre}`);
    },
    alPendiente,
  });
  const { escrito, errores, cambiar, alSalir } = formulario;
  return (
    <MarcoFormulario etiqueta="Datos del plan" formulario={formulario} textoBoton="Crear plan">
      <CampoNombre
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
        El nombre y la cancelación no se cambian después: tendrías que archivar el plan y crear
        otro.
      </p>
    </MarcoFormulario>
  );
}

function CampoNombre({
  nombre,
  error,
  alCambiar,
  alSalir,
}: {
  readonly nombre: string;
  readonly error: string | undefined;
  readonly alCambiar: (nombre: string) => void;
  readonly alSalir: () => void;
}) {
  return (
    <Campo
      etiqueta="Nombre"
      ayuda="Con desayuno, Media pensión, No reembolsable…"
      autoComplete="off"
      maxLength={40}
      aria-required
      value={nombre}
      error={error}
      onChange={(e) => {
        alCambiar(e.target.value);
      }}
      onBlur={() => {
        // Pasar de largo no es un error todavía.
        if (nombre.trim()) alSalir();
      }}
    />
  );
}

function AlCancelar({
  noReembolsable,
  error,
  alCambiar,
}: {
  readonly noReembolsable: boolean;
  readonly error: string | undefined;
  readonly alCambiar: (noReembolsable: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <GrupoOpciones
        titulo="¿Y si el huésped cancela?"
        error={error}
        opciones={[
          { valor: 'politicas', texto: 'Según las políticas' },
          { valor: 'no-reembolsable', texto: 'No reembolsable' },
        ]}
        elegida={noReembolsable ? 'no-reembolsable' : 'politicas'}
        alElegir={(valor) => {
          alCambiar(valor === 'no-reembolsable');
        }}
      />
      <p aria-live="polite" className="text-detalle text-texto-suave">
        {noReembolsable
          ? 'Quien cancela paga el 20\u00a0% del total desde que reserva, aunque avise con tiempo: es lo máximo que permite la ley. No paga si cancela el hotel, ni si reservó con 5 días o más de anticipación y se arrepiente en los 5 días hábiles siguientes, antes de llegar.'
          : 'Cancela gratis hasta cuando digan las políticas de la sede.'}
      </p>
    </div>
  );
}
