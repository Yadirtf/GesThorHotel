import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { MAXIMO_SEDES, type Sede } from '../dominio/sede';
import { AvisoErrorSedes } from './aviso-error-sedes';
import { ListaSedes } from './lista-sedes';
import { useSedes } from './use-sedes';

export interface PropiedadesPaginaSedes {
  readonly acceso: AccesoListo;
  /** «Agregar una sede» (lo pone la ruta). */
  readonly enlaceNueva: ReactNode;
  readonly enlaceSede: (sede: Sede) => ReactNode;
  /** Lo que se acaba de hacer en la ficha de una sede (p. ej. «Playa quedó inactiva»). */
  readonly hecho?: string | undefined;
}

/** Tus sedes: todas las del hotel, con lo que les falta. Una sola acción principal, agregar. */
export function PaginaSedes({ acceso, enlaceNueva, enlaceSede, hecho }: PropiedadesPaginaSedes) {
  const consulta = useSedes();
  const datos = consulta.data;
  const enTope = datos?.ok === true && datos.valor.length >= MAXIMO_SEDES;
  return (
    <>
      <EncabezadoPagina
        antetitulo="Sedes"
        titulo="Tus sedes"
        descripcion="Cada sede tiene su equipo, sus habitaciones y su operación. Aquí agregas una o completas sus datos."
        acciones={datos?.ok && !enTope ? enlaceNueva : undefined}
      />
      {hecho ? <Aviso tono="exito" titulo={hecho} /> : null}
      {!datos ? (
        <CargandoFichas etiqueta="Cargando tus sedes" />
      ) : !datos.ok ? (
        <AvisoErrorSedes error={datos.error} reintentar={() => void consulta.refetch()} />
      ) : (
        <>
          {enTope ? (
            <Aviso tono="info" titulo={`Tu hotel tiene ${MAXIMO_SEDES} sedes, el máximo`}>
              <p>Si necesitas más, escríbenos a soporte.</p>
            </Aviso>
          ) : null}
          <ListaSedes sedes={datos.valor} sedeActiva={acceso.sede.sedeId} enlaceSede={enlaceSede} />
        </>
      )}
    </>
  );
}
