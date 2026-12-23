import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';

import type { EstadoOferta } from '../dominio/oferta-editable';
import { AvisoError } from './aviso-error';
import { useCasosConsola } from './contexto-consola';

/**
 * Pide los planes al abrir cada pantalla. No los vuelve a pedir sola: cambiar la revisión por debajo de un formulario
 * abierto borraría sin avisar lo que se guardó en otra pestaña.
 */
export function ConOferta({
  children,
}: {
  readonly children: (estado: EstadoOferta, recargar: () => Promise<unknown>) => ReactNode;
}) {
  const casos = useCasosConsola();
  const { data, dataUpdatedAt, isFetching, isFetchedAfterMount, refetch } = useQuery({
    queryKey: ['consola', 'oferta'],
    queryFn: casos.consultar,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  // Al venir de otra pantalla, lo que ella tenía puede estar atrasado: no se abre un formulario con eso.
  if (!data || !isFetchedAfterMount) return <CargandoFichas etiqueta="Cargando los planes" />;
  if (data.ok) return children(data.valor, refetch);
  return (
    <AvisoError error={data.error} clave={dataUpdatedAt}>
      <Boton
        variante="secundario"
        className="mt-3"
        cargando={isFetching}
        onClick={() => void refetch()}
      >
        Reintentar
      </Boton>
    </AvisoError>
  );
}
