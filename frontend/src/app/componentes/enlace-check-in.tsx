import { Link } from '@tanstack/react-router';

import type { VistaCalendario } from '@/funcionalidades/calendario';
import type { VistaLlegadas } from '@/funcionalidades/llegadas';
import type { PasoDeCheckIn, VistaReservas } from '@/funcionalidades/reservas';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from './enlace-boton';

const TEXTO: Readonly<Record<PasoDeCheckIn, string>> = {
  hacer: 'Hacer check-in',
  ver: 'Ver check-in',
  olvidada: 'Anotar que se alojó',
  hoja: 'Ver hoja de llegada',
};

/** Al check-in de una reserva: a hacerlo, a ver el que ya tiene, o su hoja si ya se fue. */
export function EnlaceCheckIn({
  reserva: { reservaId, numero, huesped },
  paso,
  texto = TEXTO[paso],
  principal = false,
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
  readonly paso: PasoDeCheckIn;
  /** Si donde está se entiende mejor de otra forma. */
  readonly texto?: string;
  readonly principal?: boolean;
  /** De dónde se sale, para volver a lo mismo. */
  readonly delCalendario?: VistaCalendario;
  readonly deLlegadas?: VistaLlegadas;
  readonly deGrupo?: string;
  readonly deCierre?: boolean;
  readonly deReservas?: VistaReservas | undefined;
}) {
  return (
    <Link
      to="/reservas/$reservaId/check-in"
      params={{ reservaId }}
      state={{
        ...(delCalendario && { delCalendario }),
        ...(deLlegadas && { deLlegadas }),
        ...(deGrupo && { deGrupo }),
        ...(deCierre && { deCierre }),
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
