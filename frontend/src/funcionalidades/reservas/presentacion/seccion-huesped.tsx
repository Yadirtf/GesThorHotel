import { useCallback, useId } from 'react';

import { ErrorCampo } from '@/compartido/ui/partes-campo';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ElegirHuesped, type PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';

import type { HuespedDeReserva } from '../dominio/borrador';

/** A nombre de quién queda, o que no quiso dar sus datos. */
export function SeccionHuesped({
  titulo,
  ayuda,
  elegido: { huesped, sinDatos },
  error,
  alElegir,
  alRegistrar,
  alPendiente,
  ...enlaces
}: Pick<PropiedadesElegirHuesped, 'enlaceContacto' | 'claseEnlace' | 'alPendiente' | 'textos'> & {
  readonly titulo: string;
  readonly ayuda?: string;
  readonly elegido: { readonly huesped: HuespedDeReserva | null; readonly sinDatos: boolean };
  readonly error: string | undefined;
  readonly alElegir: (elegido: {
    readonly huesped: HuespedDeReserva | null;
    readonly sinDatos: boolean;
  }) => void;
  /** Está llenando la ficha de uno nuevo, o ya no. */
  readonly alRegistrar: (registrando: boolean) => void;
}) {
  const id = useId();
  const alLlenarFicha = useCallback(
    (pendiente: boolean) => {
      alRegistrar(pendiente);
      alPendiente(pendiente);
    },
    [alRegistrar, alPendiente],
  );
  return (
    <Tarjeta aria-labelledby={id}>
      <div
        role="group"
        aria-labelledby={id}
        aria-describedby={error ? `${id}-error` : undefined}
        {...(error ? { 'data-invalido': '', tabIndex: -1 } : {})}
        className="space-y-5 rounded-control"
      >
        <div className="space-y-1">
          <h2 id={id} className="font-titulo text-subtitulo font-semibold">
            {titulo}
          </h2>
          {ayuda ? <p className="text-texto-suave">{ayuda}</p> : null}
        </div>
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
        {error ? <ErrorCampo id={`${id}-error`}>{error}</ErrorCampo> : null}
      </div>
    </Tarjeta>
  );
}
