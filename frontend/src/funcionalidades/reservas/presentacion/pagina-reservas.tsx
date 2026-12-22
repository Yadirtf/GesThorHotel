import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useEffect, useState } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { vistaDe } from '../dominio/bandeja';
import { hoyEnElHotel } from '../dominio/estadia';
import type { ErrorReservas, Reserva } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { AvisoEnvio } from './aviso-envio';
import { detalleFallo } from './textos-precio';
import { useBandeja } from './use-bandeja';
import { useRetomar } from './use-nueva-reserva';
import { FalloReservas, useUltimasReservas } from './use-reservas';

export interface PropiedadesPaginaReservas {
  readonly sede: AccesoListo['sede'];
  readonly enlaceNueva: (texto: string) => ReactNode;
  readonly alRetomar: () => void;
}

/** Las últimas reservas creadas y, arriba, cómo va la que se acaba de pedir. */
export function PaginaReservas({ sede, enlaceNueva, alRetomar }: PropiedadesPaginaReservas) {
  const [hoy] = useState(hoyEnElHotel);
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Reservas"
        descripcion="Las últimas que se han hecho."
        acciones={enlaceNueva('Crear una reserva')}
      />
      <Envios sedeId={sede.sedeId} hoy={hoy} alRetomar={alRetomar} />
      <Ultimas sedeId={sede.sedeId} hoy={hoy} enlaceNueva={enlaceNueva} />
    </>
  );
}

function Envios({
  sedeId,
  hoy,
  alRetomar,
}: {
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly alRetomar: () => void;
}) {
  const { envios, quitar, reintentar, olvidarConfirmadas } = useBandeja(sedeId);
  const { retomar, hayOtra } = useRetomar(sedeId);
  // Al salir de aquí, la que quedó ya se vio.
  useEffect(() => olvidarConfirmadas, [olvidarConfirmadas]);
  return envios.toReversed().map((envio) => (
    // Cada cambio de estado se anuncia; un reintento no cambia lo que se ve.
    <ZonaEnfocada key={`${envio.pedido.reservaId}-${vistaDe(envio)}`}>
      <AvisoEnvio
        envio={envio}
        hoy={hoy}
        hayOtra={hayOtra}
        alReintentar={reintentar}
        alRetomar={() => {
          retomar(envio);
          alRetomar();
        }}
        alDescartar={() => {
          quitar(envio.pedido.reservaId);
        }}
      />
    </ZonaEnfocada>
  ));
}

const errorDe = (error: Error): ErrorReservas =>
  error instanceof FalloReservas ? error.causa : { tipo: 'inesperado' };

function Ultimas({
  sedeId,
  hoy,
  enlaceNueva,
}: {
  readonly sedeId: string;
  readonly hoy: Fecha;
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
      <ListaFichas etiqueta="Últimas reservas">
        {reservas.map((reserva) => (
          <FichaReserva key={reserva.reservaId} reserva={reserva} hoy={hoy} />
        ))}
      </ListaFichas>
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

function FichaReserva({ reserva, hoy }: { readonly reserva: Reserva; readonly hoy: Fecha }) {
  const { numero, tipo, personas, huesped, total } = reserva;
  return (
    <Ficha
      titulo={huesped ?? 'Sin datos del huésped'}
      detalles={[
        `Reserva ${numero} · ${tipo} · ${textoPersonas(personas)}`,
        textoEstadia(reserva, hoy),
      ]}
      accion={<p className="font-semibold tabular-nums">{textoDinero(total)}</p>}
    />
  );
}
