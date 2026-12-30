import { Link } from '@tanstack/react-router';

import type { VistaCalendario } from '@/funcionalidades/calendario';
import type { VistaLlegadas } from '@/funcionalidades/llegadas';

import type { VistaReservas } from '@/funcionalidades/reservas';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from './enlace-boton';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Se va a la cuenta a registrar un pago: el diálogo se abre solo, una vez. */
    aPagar?: boolean | undefined;
  }
}

/** Lo que se va a hacer en la cuenta, si no es solo verla. */
export type Registrar = 'anticipo' | 'pago';

/** A la cuenta de una reserva. En una lista hay muchos iguales: el nombre accesible dice de cuál. */
export function EnlaceCuenta({
  reserva: { reservaId, numero, huesped },
  principal = false,
  registrar = null,
  alCheckOut = false,
  deReservas,
  delCalendario,
  deLlegadas,
  deGrupo,
  deCierre,
}: {
  readonly reserva: {
    readonly reservaId: string;
    readonly numero: number;
    readonly huesped: string | null;
  };
  readonly principal?: boolean;
  readonly registrar?: Registrar | null;
  /** Ya es su día de salida: ahí se hace el check-out (#102). */
  readonly alCheckOut?: boolean;
  /** De dónde se sale, para volver a lo mismo. */
  readonly delCalendario?: VistaCalendario;
  readonly deLlegadas?: VistaLlegadas;
  readonly deGrupo?: string;
  readonly deCierre?: boolean;
  readonly deReservas?: VistaReservas | undefined;
}) {
  const texto = registrar
    ? `Registrar ${registrar}`
    : alCheckOut
      ? 'Ir al check-out'
      : 'Ver la cuenta';
  return (
    <Link
      to="/reservas/$reservaId/cuenta"
      params={{ reservaId }}
      state={{
        ...(delCalendario && { delCalendario }),
        ...(deLlegadas && { deLlegadas }),
        ...(deGrupo && { deGrupo }),
        ...(deCierre && { deCierre }),
        ...(deReservas && { deReservas }),
        ...(registrar && { aPagar: true }),
      }}
      className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
      aria-label={`${texto} de la reserva ${numero}${huesped ? `, ${huesped}` : ''}`}
    >
      {/* Con guion que no se parte al final del renglón. */}
      {texto.replaceAll('-', '\u2011')}
    </Link>
  );
}
