import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { BarraAviso } from '@/compartido/ui/barra-aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { EstadoOferta } from '../dominio/oferta-editable';
import { AvisoError } from './aviso-error';
import { ConOferta } from './con-oferta';
import { EstadoPublicacion } from './estado-publicacion';
import { type EnlacesPlanes, ListaPlanes } from './lista-planes';
import { ListaSueltos } from './lista-sueltos';
import { useOrden } from './mover-plan';

export interface PropiedadesPaginaPlanes extends EnlacesPlanes {
  /** Lo que se acaba de hacer en otra pantalla. */
  readonly hecho: string | undefined;
  readonly enlaceSueltos: ReactNode;
  readonly enlaceRevisar: ReactNode;
  /** Arma tu plan, como lo ve un hotel. */
  readonly enlaceVerlos: ReactNode;
}

/** Los planes y precios de GesThorHotel (#219): se editan en borrador y se publican todos juntos. */
export function PaginaPlanes(propiedades: PropiedadesPaginaPlanes) {
  return (
    <>
      <EncabezadoPagina
        antetitulo="Consola de GesThorHotel"
        titulo="Planes y precios"
        descripcion="Lo que cambies aquí queda en borrador. Los hoteles lo ven cuando lo publicas."
      />
      {propiedades.hecho ? (
        <ZonaEnfocada>
          <Aviso tono="exito" titulo={propiedades.hecho} />
        </ZonaEnfocada>
      ) : null}
      <ConOferta>
        {(estado, recargar) => <Planes {...propiedades} estado={estado} recargar={recargar} />}
      </ConOferta>
    </>
  );
}

function Planes({
  estado,
  recargar,
  enlaceNuevo,
  enlaceEditar,
  enlaceSueltos,
  enlaceRevisar,
  enlaceVerlos,
}: PropiedadesPaginaPlanes & {
  readonly estado: EstadoOferta;
  readonly recargar: () => Promise<unknown>;
}) {
  const orden = useOrden(estado, recargar);
  return (
    <>
      <EstadoPublicacion
        estado={estado}
        enlaceRevisar={enlaceRevisar}
        enlaceVerlos={enlaceVerlos}
      />
      {orden.error ? (
        <AvisoError error={orden.error} clave={orden.intento}>
          {orden.error.tipo === 'cambio' ? (
            <p>Esta es la lista al día. Vuelve a mover el plan.</p>
          ) : null}
        </AvisoError>
      ) : null}
      <ListaPlanes
        planes={estado.borrador.planes}
        orden={orden}
        enlaceNuevo={enlaceNuevo}
        enlaceEditar={enlaceEditar}
      />
      <ListaSueltos estado={estado} enlaceSueltos={enlaceSueltos} />
      <BarraAviso texto={orden.dicho} />
    </>
  );
}
