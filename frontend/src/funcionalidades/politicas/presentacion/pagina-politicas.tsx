import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import type { ErrorPoliticas, PoliticasVigentes } from '../dominio/politicas';
import { FormularioPoliticas } from './formulario-politicas';
import { FrasesHuesped } from './frases-huesped';
import { usePoliticas } from './use-politicas';

export interface PropiedadesPaginaPoliticas {
  readonly sede: AccesoListo['sede'];
  readonly enlaceInicio: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
}

/** Las reglas de la sede: quien la administra las define y recepción las consulta para decírselas al huésped. */
export function PaginaPoliticas({ sede, enlaceInicio, alPendiente }: PropiedadesPaginaPoliticas) {
  if (!sede.permisos.includes('reservas.gestionar')) {
    return (
      <EstadoVacio
        nivel={1}
        icono="recibo"
        titulo="Las políticas las ve quien atiende reservas"
        descripcion="Si necesitas verlas, pídeselo al administrador."
        accion={enlaceInicio}
      />
    );
  }
  return <ConPoliticas sede={sede} alPendiente={alPendiente} />;
}

function ConPoliticas({ sede, alPendiente }: Omit<PropiedadesPaginaPoliticas, 'enlaceInicio'>) {
  const consulta = usePoliticas(sede.sedeId);
  const { data } = consulta;
  const edita = sede.permisos.includes('politicas.gestionar');
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Políticas de la sede"
        descripcion={
          edita
            ? 'Las reglas que recepción le dice a cada huésped. Si las cambias, las reservas ya hechas conservan las suyas.'
            : 'Lo que aplica a las reservas nuevas de esta sede.'
        }
      />
      {!data ? (
        <CargandoFichas etiqueta="Cargando las políticas" />
      ) : !data.ok ? (
        <CargaFallida
          error={data.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      ) : edita ? (
        <Editor cargadas={data.valor} alPendiente={alPendiente} />
      ) : (
        <Tarjeta aria-labelledby="titulo-frases" className="space-y-4">
          <h2 id="titulo-frases" className="font-titulo text-subtitulo font-semibold">
            Así se lo dices al huésped
          </h2>
          <FrasesHuesped politicas={data.valor} />
        </Tarjeta>
      )}
    </>
  );
}

const AVISOS = {
  guardadas: { titulo: 'Guardaste las políticas', detalle: 'Aplican a las reservas nuevas.' },
  otras: {
    titulo: 'Quedaron las políticas que ya estaban guardadas',
    detalle: 'No tienes que guardar nada más.',
  },
} as const;

interface EstadoEditor {
  readonly vigentes: PoliticasVigentes;
  readonly vez: number;
  readonly aviso: keyof typeof AVISOS | null;
}

/** Al guardar o al tomar las de otra persona, el formulario vuelve a empezar con las vigentes. */
function Editor({
  cargadas,
  alPendiente,
}: {
  readonly cargadas: PoliticasVigentes;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const [{ vigentes, vez, aviso }, setEstado] = useState<EstadoEditor>({
    vigentes: cargadas,
    vez: 0,
    aviso: null,
  });
  const empezarCon = (nuevas: PoliticasVigentes, de: keyof typeof AVISOS) => {
    setEstado((previo) => ({ vigentes: nuevas, vez: previo.vez + 1, aviso: de }));
  };
  return (
    <>
      {aviso ? (
        <ZonaEnfocada key={vez}>
          <Aviso tono={aviso === 'guardadas' ? 'exito' : 'info'} titulo={AVISOS[aviso].titulo}>
            {AVISOS[aviso].detalle}
          </Aviso>
        </ZonaEnfocada>
      ) : vigentes.version === 0 ? (
        <Aviso tono="info" titulo="Revisa estas políticas">
          Empezamos con lo más usual. Ajústalas a tu hotel y guárdalas.
        </Aviso>
      ) : null}
      <FormularioPoliticas
        key={`formulario-${vez}`}
        vigentes={vigentes}
        alPendiente={alPendiente}
        alEnviar={() => {
          setEstado((previo) => ({ ...previo, aviso: null }));
        }}
        alGuardar={(nuevas) => {
          empezarCon(nuevas, 'guardadas');
        }}
        alUsarOtras={(otras) => {
          empezarCon(otras, 'otras');
        }}
      />
    </>
  );
}

function CargaFallida({
  error,
  cargando,
  alReintentar,
}: {
  readonly error: ErrorPoliticas;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar las políticas">
      <p>
        {error.tipo === 'sin-conexion'
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
