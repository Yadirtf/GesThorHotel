import { type ReactNode, type SyntheticEvent, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorCancelar } from '../dominio/cancelacion';
import { leerNumero } from '../dominio/numero-reserva';
import type { Reserva } from '../dominio/reserva';
import { textoFalloCancelar } from './textos-cancelar';
import { useReservaPorNumero } from './use-reservas';

/** Encontrar una reserva por el número que dicta el huésped. Mientras se ve una, no estorban las demás. */
export function BuscarReserva({
  sedeId,
  conPin,
  ficha,
  children,
}: {
  readonly sedeId: string;
  readonly conPin: boolean;
  readonly ficha: (reserva: Reserva) => ReactNode;
  /** Lo que se ve si no se está buscando. */
  readonly children: ReactNode;
}) {
  const { texto, setTexto, buscado, error, data, isFetching, buscar, dejar } = useBuscar(sedeId);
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

function useBuscar(sedeId: string) {
  const [texto, setTexto] = useState('');
  const [buscado, setBuscado] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const { data, isFetching, refetch } = useReservaPorNumero(sedeId, buscado);
  const buscar = (evento: SyntheticEvent) => {
    evento.preventDefault();
    const numero = leerNumero(texto);
    setError(numero === null ? 'Escribe el número de la reserva, por ejemplo 1042.' : undefined);
    if (numero !== null && numero === buscado) void refetch();
    setBuscado(numero);
  };
  const dejar = () => {
    setBuscado(null);
    setTexto('');
  };
  return { texto, setTexto, buscado, error, data, isFetching, buscar, dejar };
}

function NoSeEncontro({
  error,
  numero,
  conPin,
}: {
  readonly error: ErrorCancelar;
  readonly numero: number;
  readonly conPin: boolean;
}) {
  const { titulo, detalle } = textoFalloCancelar(error, numero);
  if (error === 'no-encontrada') {
    return (
      <Aviso tono="info" titulo={titulo}>
        <p>{detalle}</p>
        {conPin ? <p>Si ya terminó o se canceló, entra con tu contraseña para verla.</p> : null}
      </Aviso>
    );
  }
  const muySeguido = error === 'muy-seguido';
  return (
    <Aviso
      tono="peligro"
      titulo={muySeguido ? 'Buscaste muchas veces seguidas' : 'No pudimos buscarla'}
    >
      <p>{muySeguido ? 'Espera un minuto y vuelve a buscar.' : detalle}</p>
    </Aviso>
  );
}
