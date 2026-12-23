import { type ReactNode, type SyntheticEvent, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { leerNumero } from '../dominio/numero-reserva';
import type { ErrorBuscar, Reserva } from '../dominio/reserva';
import type { TextoAviso } from './textos-precio';
import { useReservaPorNumero } from './use-reservas';

/** Encontrar una reserva por el número que dicta el huésped. Mientras se ve una, no estorban las demás. */
export function BuscarReserva({
  sedeId,
  conPin,
  inicial,
  ficha,
  alBuscar,
  children,
}: {
  readonly sedeId: string;
  readonly conPin: boolean;
  /** La que se eligió en el buscador de la barra. */
  readonly inicial: number | null;
  readonly ficha: (reserva: Reserva) => ReactNode;
  /** Lo que se contaba de otra reserva ya no viene al caso. */
  readonly alBuscar: () => void;
  /** Lo que se ve si no se está buscando. */
  readonly children: ReactNode;
}) {
  const { texto, setTexto, buscado, error, data, isFetching, buscar, dejar } = useBuscar(
    sedeId,
    inicial,
    alBuscar,
  );
  return (
    <>
      <form noValidate role="search" onSubmit={buscar}>
        <Campo
          etiqueta="Número de reserva"
          autoComplete="off"
          inputMode="numeric"
          enterKeyHint="search"
          maxLength={12}
          value={texto}
          error={error}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          accesorio={
            <Boton type="submit" variante="secundario" cargando={isFetching}>
              {isFetching ? 'Buscando…' : 'Buscar'}
            </Boton>
          }
        />
      </form>
      {buscado !== null && data ? (
        <ZonaEnfocada key={buscado} className="space-y-3">
          {data.ok ? (
            <ListaFichas etiqueta="Reserva encontrada">{ficha(data.valor)}</ListaFichas>
          ) : (
            <NoSeEncontro error={data.error} numero={buscado} conPin={conPin} />
          )}
          <Boton variante="secundario" onClick={dejar}>
            Ver las últimas reservas
          </Boton>
        </ZonaEnfocada>
      ) : (
        children
      )}
    </>
  );
}

function useBuscar(sedeId: string, inicial: number | null, alBuscar: () => void) {
  const [texto, setTexto] = useState(inicial === null ? '' : String(inicial));
  const [buscado, setBuscado] = useState(inicial);
  const [error, setError] = useState<string>();
  const { data, isFetching, refetch } = useReservaPorNumero(sedeId, buscado);
  const buscar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const numero = leerNumero(texto);
    setError(numero === null ? 'Escribe el número de la reserva, por ejemplo 1042.' : undefined);
    if (numero === null) evento.currentTarget.querySelector('input')?.focus();
    else alBuscar();
    if (numero !== null && numero === buscado) void refetch();
    setBuscado(numero);
  };
  const dejar = () => {
    setBuscado(null);
    setTexto('');
  };
  return { texto, setTexto, buscado, error, data, isFetching, buscar, dejar };
}

const POR_QUE: Readonly<Record<Exclude<ErrorBuscar, 'no-encontrada'>, TextoAviso>> = {
  'muy-seguido': {
    titulo: 'Buscaste muchas veces seguidas',
    detalle: 'Espera un minuto y vuelve a buscar.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para ver reservas',
    detalle: 'Pídele al dueño que revise tu rol.',
  },
  'sin-conexion': {
    titulo: 'No pudimos buscarla',
    detalle: 'Revisa tu internet y vuelve a buscar.',
  },
  inesperado: {
    titulo: 'No pudimos buscarla',
    detalle: 'Algo salió mal de nuestro lado. Vuelve a buscar en un momento.',
  },
};

function NoSeEncontro({
  error,
  numero,
  conPin,
}: {
  readonly error: ErrorBuscar;
  readonly numero: number;
  readonly conPin: boolean;
}) {
  if (error === 'no-encontrada') {
    return (
      <Aviso tono="info" titulo={`No encontramos la reserva ${numero}`}>
        <p>Revisa el número con el huésped.</p>
        {conPin ? <p>Si ya terminó o se canceló, entra con tu contraseña para verla.</p> : null}
      </Aviso>
    );
  }
  const { titulo, detalle } = POR_QUE[error];
  return (
    <Aviso tono="peligro" titulo={titulo}>
      <p>{detalle}</p>
    </Aviso>
  );
}
