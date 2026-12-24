import { type ReactNode, useCallback } from 'react';

import { ElegirHuesped, type PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';

import type { HuespedDeReserva } from '../dominio/borrador';
import { SeccionQuien } from './seccion-quien';

export interface PropiedadesPersona extends Pick<
  PropiedadesElegirHuesped,
  'enlaceContacto' | 'claseEnlace' | 'alPendiente' | 'textos'
> {
  readonly elegido: { readonly huesped: HuespedDeReserva | null; readonly sinDatos: boolean };
  readonly alElegir: (elegido: {
    readonly huesped: HuespedDeReserva | null;
    readonly sinDatos: boolean;
  }) => void;
  /** Está llenando la ficha de uno nuevo, o ya no. */
  readonly alRegistrar: (registrando: boolean) => void;
}

/** A nombre de quién queda, o que no quiso dar sus datos. */
export const SeccionHuesped = ({
  titulo,
  error,
  pie,
  ...persona
}: PropiedadesPersona & {
  readonly titulo: string;
  readonly error: string | undefined;
  readonly pie?: ReactNode;
}) => (
  <SeccionQuien {...{ titulo, error }}>
    <ElegirPersona {...persona} />
    {pie}
  </SeccionQuien>
);

export function ElegirPersona({
  elegido: { huesped, sinDatos },
  alElegir,
  alRegistrar,
  alPendiente,
  ...enlaces
}: PropiedadesPersona) {
  const alLlenarFicha = useCallback(
    (pendiente: boolean) => {
      alRegistrar(pendiente);
      alPendiente(pendiente);
    },
    [alRegistrar, alPendiente],
  );
  return (
    <ElegirHuesped
      elegido={huesped}
      sinDatos={sinDatos}
      {...enlaces}
      alElegir={(nuevo) => {
        alElegir({ huesped: nuevo, sinDatos: false });
      }}
      alSeguirSinDatos={() => {
        alElegir({ huesped: null, sinDatos: true });
      }}
      alPendiente={alLlenarFicha}
    />
  );
}
