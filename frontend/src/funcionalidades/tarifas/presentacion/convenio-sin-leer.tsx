import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import { AvisoDeFallo } from './aviso-error-tarifas';
import type { useConvenio } from './use-tarifas';

/** Mientras llega el convenio de la empresa, o por qué no llegó. */
export function ConvenioSinLeer({
  convenio: { data, isFetching, errorUpdatedAt, dataUpdatedAt, refetch },
  titulo,
  enlaceVolver,
}: {
  readonly convenio: ReturnType<typeof useConvenio>;
  readonly titulo: string;
  readonly enlaceVolver: ReactNode;
}) {
  const fallo = data && !data.ok ? data : undefined;
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina titulo={titulo} />
      {fallo ? (
        <>
          <AvisoDeFallo resultado={fallo} clave={dataUpdatedAt + errorUpdatedAt} />
          <Boton variante="secundario" cargando={isFetching} onClick={() => void refetch()}>
            Reintentar
          </Boton>
        </>
      ) : (
        <CargandoFichas etiqueta="Cargando la tarifa de convenio" />
      )}
    </>
  );
}
