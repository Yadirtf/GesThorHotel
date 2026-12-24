import { consultar } from './apoyo-habitaciones';

/** Apoyo de los ataques a la empresa de una reserva (#92, entrega 3a): lo guardado, sin pasar por la API. */
export const companiaDeReserva = async (reservaId: string): Promise<(string | null)[]> =>
  (
    await consultar<{ c: string | null }>('SELECT compania_id AS c FROM reservas WHERE id = $1', [
      reservaId,
    ])
  ).map(({ c }) => c);
