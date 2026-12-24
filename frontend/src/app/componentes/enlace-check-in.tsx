import { Link } from '@tanstack/react-router';

import type { VistaCalendario } from '@/funcionalidades/calendario';
import type { VistaLlegadas } from '@/funcionalidades/llegadas';
import type { VistaReservas } from '@/funcionalidades/reservas';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from './enlace-boton';

/** Al check-in de una reserva: a hacerlo, o a ver el que ya tiene. */
export function EnlaceCheckIn({
  reserva: { reservaId, numero, huesped },
  hecho,
  principal = false,
  deReservas,
  delCalendario,
  deLlegadas,
  deGrupo,
}: {
  readonly reserva: {
    readonly reservaId: string;
    readonly numero: number;
    readonly huesped: string | null;
  };
  readonly hecho: boolean;
  readonly principal?: boolean;
  /** De dónde se sale, para volver a lo mismo. */
  readonly delCalendario?: VistaCalendario;
  readonly deLlegadas?: VistaLlegadas;
  readonly deGrupo?: string;
  readonly deReservas?: VistaReservas | undefined;
}) {
  const texto = hecho ? 'Ver check-in' : 'Hacer check-in';
  return (
    <Link
      to="/reservas/$reservaId/check-in"
      params={{ reservaId }}
      state={{
        ...(delCalendario && { delCalendario }),
        ...(deLlegadas && { deLlegadas }),
        ...(deGrupo && { deGrupo }),
        ...(deReservas && { deReservas }),
      }}
      className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
      aria-label={`${texto}, reserva ${numero}${huesped ? `, ${huesped}` : ''}`}
    >
      {/* Con guion que no se parte al final del renglón. */}
      {texto.replaceAll('-', '\u2011')}
    </Link>
  );
}
