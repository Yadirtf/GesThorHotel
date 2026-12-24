import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type Huesped, nombreCompleto } from '../dominio/huespedes';
import { CargaFallida } from './carga-fallida';
import { DatosFicha } from './datos-ficha';
import { type ElegirCompania, SeccionCompania } from './seccion-compania';
import { SeccionPermiso } from './seccion-permiso';
import { useHuesped } from './use-huespedes';

export interface PropiedadesPaginaHuesped {
  readonly huespedId: string;
  /** Lo que se acaba de hacer, para decirlo una vez. */
  readonly hecho: string | undefined;
  readonly enlaceVolver: ReactNode;
  readonly enlaceCorregir: ReactNode;
  readonly enlaceContacto: ReactNode;
  readonly claseEnlace: string;
  /** La lista de empresas del hotel, que es de otra funcionalidad. */
  readonly elegirCompania: ElegirCompania;
  /** Sus estadías, si quien mira lleva reservas. */
  readonly reservas: ReactNode;
}

export function PaginaHuesped({ huespedId, enlaceVolver, ...ficha }: PropiedadesPaginaHuesped) {
  const consulta = useHuesped(huespedId);
  const { data } = consulta;
  if (data?.ok) {
    return (
      <>
        {enlaceVolver}
        <FichaHuesped huesped={data.valor} {...ficha} />
      </>
    );
  }
  if (data?.error.tipo === 'no-encontrado') {
    return (
      <EstadoVacio
        nivel={1}
        icono="usuario"
        titulo="No encontramos esa ficha"
        descripcion="Búscalo por su documento o su celular."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina titulo="Huésped" />
      {data ? (
        <CargaFallida
          error={data.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando la ficha" cantidad={2} />
      )}
    </>
  );
}

function FichaHuesped({
  huesped,
  hecho,
  enlaceCorregir,
  enlaceContacto,
  claseEnlace,
  elegirCompania,
  reservas,
}: { readonly huesped: Huesped } & Omit<PropiedadesPaginaHuesped, 'huespedId' | 'enlaceVolver'>) {
  const [aviso, setAviso] = useState(hecho);
  const bloqueada = huesped.autorizacion.estado === 'revocada';
  const [alAbrir] = useState(bloqueada);
  return (
    <>
      {aviso ? (
        <ZonaEnfocada key={aviso}>
          <Aviso tono="exito" titulo={aviso} />
        </ZonaEnfocada>
      ) : null}
      <EncabezadoPagina
        antetitulo="Huésped"
        titulo={nombreCompleto(huesped)}
        acciones={bloqueada ? null : enlaceCorregir}
      />
      {bloqueada ? <Bloqueada enfocar={!alAbrir && !aviso} /> : null}
      <DatosFicha huesped={huesped} bloqueada={bloqueada} />
      {bloqueada ? null : (
        <SeccionCompania {...{ huesped, elegirCompania, enlaceContacto, claseEnlace }} />
      )}
      {bloqueada ? null : reservas}
      <SeccionPermiso
        key={huesped.autorizacion.registradaEn}
        huesped={huesped}
        enlaceContacto={enlaceContacto}
        claseEnlace={claseEnlace}
        alLograr={setAviso}
      />
    </>
  );
}

/** Si la retiró mientras se trabajaba en su ficha, hay que decirlo: lo que se hacía desaparece. */
function Bloqueada({ enfocar }: { readonly enfocar: boolean }) {
  const aviso = (
    <Aviso tono="advertencia" titulo="Retiró su autorización">
      <p>No uses sus datos ni lo contactes. Su ficha está bloqueada hasta que autorice otra vez.</p>
    </Aviso>
  );
  return enfocar ? <ZonaEnfocada>{aviso}</ZonaEnfocada> : aviso;
}
