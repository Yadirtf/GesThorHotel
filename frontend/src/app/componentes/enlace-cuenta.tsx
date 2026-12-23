import { Link } from '@tanstack/react-router';

import type { VistaCalendario } from '@/funcionalidades/calendario';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from './enlace-boton';

/** A la cuenta de una reserva. En una lista hay muchos iguales: el nombre accesible dice de cuál. */
export function EnlaceCuenta({
  reserva: { reservaId, numero, huesped },
  principal = false,
  delCalendario,
}: {
  readonly reserva: {
    readonly reservaId: string;
    readonly numero: number;
    readonly huesped: string | null;
  };
  readonly principal?: boolean;
  readonly delCalendario?: VistaCalendario;
}) {
  return (
    <Link
      to="/reservas/$reservaId/cuenta"
      params={{ reservaId }}
      state={delCalendario ? { delCalendario } : {}}
      className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
      aria-label={`Ver la cuenta de la reserva ${numero}${huesped ? `, ${huesped}` : ''}`}
    >
      Ver la cuenta
    </Link>
  );
}
