import { type ReactNode, useRef } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { estaCerrada, type TurnoCaja } from '../dominio/caja';
import { AvisoCarga } from './aviso-carga';
import { PasoContar } from './paso-contar';
import { PasoDiferencias } from './paso-diferencias';
import { ResultadoCierre } from './resultado-cierre';
import { nombreDe, textoCuando } from './textos-caja';
import { AL_CARGAR, textoFalloCerrar } from './textos-errores-caja';
import { causaDe, useTurno } from './use-caja';
import { type CerrarCaja, useCerrarCaja } from './use-cerrar-caja';

export interface PropiedadesPaginaCerrar {
  readonly sede: AccesoListo['sede'];
  readonly turnoId: string;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly enlaceCaja: ReactNode;
}

/** Contar una caja y cerrarla (#97): la propia, o una ajena si se supervisa. */
export function PaginaCerrar({ sede, turnoId, alPendiente, enlaceCaja }: PropiedadesPaginaCerrar) {
  const consulta = useTurno(sede.sedeId, turnoId);
  const causa = consulta.data ? null : causaDe(consulta.error);
  if (causa === 'no-encontrada' || causa === 'sin-permiso') {
    const { titulo, detalle } = AL_CARGAR[causa];
    return (
      <EstadoVacio
        nivel={1}
        icono="caja"
        titulo={titulo}
        descripcion={detalle}
        accion={enlaceCaja}
      />
    );
  }
  if (consulta.data) {
    return (
      <Cerrar
        turno={consulta.data}
        ahora={consulta.dataUpdatedAt}
        {...{ alPendiente, enlaceCaja }}
      />
    );
  }
  return (
    <>
      <EncabezadoPagina titulo="Cerrar la caja" />
      {causa ? (
        <AvisoCarga
          causa={causa}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando la caja…" />
      )}
    </>
  );
}

type PropiedadesCerrar = Pick<PropiedadesPaginaCerrar, 'alPendiente' | 'enlaceCaja'> & {
  readonly turno: TurnoCaja;
  readonly ahora: number;
};

function Cerrar({ turno, ahora, alPendiente, enlaceCaja }: PropiedadesCerrar) {
  const cerrar = useCerrarCaja(turno.id, estaCerrada(turno), alPendiente);
  const terminada = cerrar.cerrado ?? turno;
  if (!estaCerrada(terminada)) {
    return <Formulario {...{ turno, ahora, cerrar, enlaceCaja }} />;
  }
  return (
    <>
      <EncabezadoPagina titulo={turno.propia ? 'Tu caja' : `Caja de ${nombreDe(turno)}`} />
      <ResultadoCierre
        turno={terminada}
        recien={cerrar.cerrado !== null}
        {...{ ahora, enlaceCaja }}
      />
    </>
  );
}

function Formulario({
  turno,
  ahora,
  cerrar,
  enlaceCaja,
}: Omit<PropiedadesCerrar, 'alPendiente'> & { readonly cerrar: CerrarCaja }) {
  const formulario = useRef<HTMLFormElement>(null);
  const contando = cerrar.descuadre === null;
  const fallo = cerrar.fallo && textoFalloCerrar(cerrar.fallo);
  const caja = turno.propia ? 'tu caja' : `la caja de ${nombreDe(turno)}`;
  return (
    <>
      {/* Al pasar de contar a explicar, o de vuelta, se empieza arriba y se anuncia. */}
      <ZonaEnfocada key={contando ? 'contar' : 'explicar'}>
        <EncabezadoPagina
          titulo={
            contando
              ? `Cuenta ${caja}`
              : `${caja.charAt(0).toUpperCase()}${caja.slice(1)} no cuadra`
          }
          descripcion={
            contando
              ? `Abierta ${textoCuando(turno.abiertaEn, ahora)} Si todo cuadra, se cierra y ya no se puede cambiar.`
              : 'Vuelve a contar si crees que se te pasó algo, o di qué pasó para cerrarla.'
          }
        />
      </ZonaEnfocada>
      <form
        ref={formulario}
        noValidate
        className="space-y-6"
        onSubmit={(evento) => {
          evento.preventDefault();
          const mando = contando ? cerrar.comparar() : cerrar.cerrarConDiferencia();
          if (!mando) enfocarPrimerError(formulario.current);
        }}
      >
        {fallo ? (
          <ZonaEnfocada key={cerrar.fallo}>
            <Aviso tono="advertencia" titulo={fallo.titulo}>
              <p>{fallo.detalle}</p>
            </Aviso>
          </ZonaEnfocada>
        ) : null}
        {contando ? (
          <PasoContar cerrar={cerrar} enlaceCaja={enlaceCaja} />
        ) : (
          <PasoDiferencias cerrar={cerrar} />
        )}
      </form>
    </>
  );
}
