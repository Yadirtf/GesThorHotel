import { Link } from '@tanstack/react-router';

import type { VistaCalendario } from '@/funcionalidades/calendario';
import type { VistaLlegadas } from '@/funcionalidades/llegadas';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from './enlace-boton';

/** A la cuenta de una reserva. En una lista hay muchos iguales: el nombre accesible dice de cuál. */
export function EnlaceCuenta({
  reserva: { reservaId, numero, huesped },
  principal = false,
  delCalendario,
  deLlegadas,
  deGrupo,
}: {
  readonly reserva: {
    readonly reservaId: string;
    readonly numero: number;
    readonly huesped: string | null;
  };
  readonly principal?: boolean;
  /** De dónde se sale, para volver a lo mismo. */
  readonly delCalendario?: VistaCalendario;
  readonly deLlegadas?: VistaLlegadas;
  readonly deGrupo?: string;
}) {
  return (
    <Link
      to="/reservas/$reservaId/cuenta"
      params={{ reservaId }}
      state={{
        ...(delCalendario && { delCalendario }),
        ...(deLlegadas && { deLlegadas }),
        ...(deGrupo && { deGrupo }),
      }}
      className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
      aria-label={`Ver la cuenta de la reserva ${numero}${huesped ? `, ${huesped}` : ''}`}
    >
      Ver la cuenta
    </Link>
  );
}
