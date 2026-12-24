import { Link } from '@tanstack/react-router';

import type { Reserva } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from './enlace-boton';

/** A los días de una reserva en el calendario, con ella señalada: ahí se cambia de habitación o de fechas. */
export const EnlaceACalendario = ({
  sedeId,
  cual: [entrada, numero, texto],
}: {
  readonly sedeId: string;
  readonly cual: readonly [entrada: Reserva['entrada'], numero: number, texto: string];
}) => (
  <Link
    to="/calendario"
    search={{ desde: entrada }}
    state={{ buscada: { que: 'reserva', id: String(numero), sedeId } }}
    className={clasesEnlaceSecundario}
    aria-label={`${texto}, reserva ${numero}`}
  >
    {texto}
  </Link>
);
