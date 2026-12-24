import { useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { estaCerrada, type TurnoCerrado } from '../dominio/caja';
import { conDiferencia } from '../dominio/diferencias';
import { AvisoCarga } from './aviso-carga';
import { DialogoCierre } from './dialogo-cierre';
import { nombreDe, textoComoQuedo, textoCuando } from './textos-caja';
import { AL_CARGAR } from './textos-errores-caja';
import { causaDe, useTurnos } from './use-caja';

interface PropiedadesLista {
  readonly sedeId: string;
  readonly supervisa: boolean;
}

/** Los cierres de la sede para quien supervisa; para los demás, los suyos. */
export function ListaCierres(propiedades: PropiedadesLista) {
  return (
    <section aria-labelledby="titulo-cierres" className="space-y-4">
      <h2 id="titulo-cierres" className="font-titulo text-subtitulo font-semibold">
        {propiedades.supervisa ? 'Cierres' : 'Mis cierres'}
      </h2>
      <Contenido {...propiedades} />
    </section>
  );
}

function Contenido({ sedeId, supervisa }: PropiedadesLista) {
  const consulta = useTurnos(sedeId, 'cerradas');
  const [visto, setVisto] = useState<TurnoCerrado | null>(null);
  const causa = causaDe(consulta.error);
  const cierres = consulta.data?.pages.flatMap((p) => p.turnos).filter(estaCerrada);
  const ahora = consulta.dataUpdatedAt;
  if (!cierres) {
    return causa ? (
      <AvisoCarga
        causa={causa}
        cargando={consulta.isFetching}
        alReintentar={() => void consulta.refetch()}
      />
    ) : (
      <CargandoFichas etiqueta="Cargando los cierres…" />
    );
  }
  if (cierres.length === 0) {
    return (
      <EstadoVacio
        icono="caja"
        nivel={3}
        titulo="Aún no hay cierres"
        descripcion="Aquí verás cada caja que se cierre, con lo que se contó y si cuadró."
      />
    );
  }
  return (
    <>
      <ListaFichas etiqueta={supervisa ? 'Cierres de caja' : 'Mis cierres de caja'}>
        {cierres.map((turno) => (
          <FichaCierre
            key={turno.id}
            {...{ turno, ahora, supervisa }}
            alVer={() => {
              setVisto(turno);
            }}
          />
        ))}
      </ListaFichas>
      <VerMas consulta={consulta} />
      {visto ? (
        <DialogoCierre
          {...{ turno: visto, ahora }}
          alCerrar={() => {
            setVisto(null);
          }}
        />
      ) : null}
    </>
  );
}

function VerMas({ consulta }: { readonly consulta: ReturnType<typeof useTurnos> }) {
  const causa = consulta.isFetchNextPageError ? causaDe(consulta.error) : null;
  return (
    <>
      {causa ? (
        <Aviso tono="advertencia" titulo="No pudimos traer más cierres">
          <p>{AL_CARGAR[causa].detalle}</p>
        </Aviso>
      ) : null}
      {consulta.hasNextPage ? (
        <Boton
          variante="secundario"
          cargando={consulta.isFetchingNextPage}
          onClick={() => void consulta.fetchNextPage()}
        >
          {consulta.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
        </Boton>
      ) : null}
    </>
  );
}

function FichaCierre({
  turno,
  ahora,
  supervisa,
  alVer,
}: {
  readonly turno: TurnoCerrado;
  readonly ahora: number;
  readonly supervisa: boolean;
  readonly alVer: () => void;
}) {
  const cuando = textoCuando(turno.cierre.cerradaEn, ahora);
  const cuadro = conDiferencia(turno.cierre.arqueo).length === 0;
  const titulo = supervisa ? nombreDe(turno) : `Cerrada ${cuando}`;
  return (
    <Ficha
      titulo={titulo}
      insignias={
        <InsigniaEstado tono={cuadro ? 'exito' : 'advertencia'}>
          {textoComoQuedo(turno.cierre.arqueo)}
        </InsigniaEstado>
      }
      detalles={[
        ...(supervisa ? [`Cerrada ${cuando}`] : []),
        `Abierta ${textoCuando(turno.abiertaEn, ahora)}`,
      ]}
      accion={
        <Boton
          variante="secundario"
          aria-label={`Ver cierre de ${nombreDe(turno)}, ${cuando}`}
          onClick={alVer}
        >
          Ver cierre
        </Boton>
      }
    />
  );
}
