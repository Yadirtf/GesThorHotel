import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ListaFichas } from '@/compartido/ui/lista-fichas';

import type { ErrorReservas, Reserva } from '../dominio/reserva';
import { detalleFallo } from './textos-precio';
import { FalloReservas, useUltimasReservas } from './use-reservas';

const errorDe = (error: Error): ErrorReservas =>
  error instanceof FalloReservas ? error.causa : { tipo: 'inesperado' };

/** Las últimas creadas, por páginas. */
export function UltimasReservas({
  sedeId,
  ficha,
  enlaceNueva,
}: {
  readonly sedeId: string;
  readonly ficha: (reserva: Reserva) => ReactNode;
  readonly enlaceNueva: (texto: string) => ReactNode;
}) {
  const consulta = useUltimasReservas(sedeId);
  const { data, error, isFetching } = consulta;
  const fallida = error ? (
    <Aviso tono="peligro" titulo="No pudimos cargar las reservas">
      <p>{detalleFallo(errorDe(error))}</p>
      <Boton
        variante="secundario"
        className="mt-3"
        cargando={isFetching}
        onClick={() => void (data ? consulta.fetchNextPage() : consulta.refetch())}
      >
        Reintentar
      </Boton>
    </Aviso>
  ) : null;
  if (!data) return fallida ?? <CargandoFichas etiqueta="Cargando las reservas" />;
  const reservas = data.pages.flatMap((pagina) => pagina.reservas);
  if (reservas.length === 0) {
    return (
      <EstadoVacio
        icono="calendario"
        titulo="Aún no hay reservas"
        descripcion="Cuando crees una, la verás aquí al instante."
        accion={enlaceNueva('Crear la primera reserva')}
      />
    );
  }
  return (
    <>
      <ListaFichas etiqueta="Últimas reservas">{reservas.map(ficha)}</ListaFichas>
      {fallida}
      {consulta.hasNextPage && !fallida ? (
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
