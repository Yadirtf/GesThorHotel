import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { FormularioBusqueda } from './formulario-busqueda';
import { ResultadosBusqueda } from './resultados-busqueda';
import { useBusqueda } from './use-busqueda';

export interface PropiedadesPaginaBuscarHuesped {
  readonly enlaceNuevo: (texto: string, principal: boolean) => ReactNode;
  readonly enlaceFicha: (huespedId: string, nombre: string) => ReactNode;
  /** Solo para el dueño. */
  readonly enlaceContacto: ReactNode;
  readonly alEncontrar: (huespedId: string) => void;
  /** Lo que se acaba de hacer, para decirlo una vez. */
  readonly hecho: string | undefined;
}

export function PaginaBuscarHuesped({
  enlaceNuevo,
  enlaceFicha,
  enlaceContacto,
  alEncontrar,
  hecho,
}: PropiedadesPaginaBuscarHuesped) {
  const busqueda = useBusqueda({
    alEncontrar: ({ huespedId }) => {
      alEncontrar(huespedId);
    },
  });
  const { encontrados, envio } = busqueda;
  return (
    <>
      <EncabezadoPagina
        titulo="Huéspedes"
        descripcion="Busca primero: si ya vino a cualquiera de tus sedes, su ficha existe."
      />
      {hecho ? (
        <ZonaEnfocada>
          <Aviso tono="exito" titulo={hecho} />
        </ZonaEnfocada>
      ) : null}
      <Tarjeta aria-label="Buscar huésped" className="space-y-5">
        <FormularioBusqueda busqueda={busqueda} autoFocus={!hecho} />
      </Tarjeta>
      {encontrados ? (
        <ResultadosBusqueda key={envio} {...{ encontrados, enlaceNuevo, enlaceFicha }} />
      ) : null}
      {enlaceContacto}
    </>
  );
}
