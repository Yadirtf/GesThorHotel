import { Dinero, type Fecha } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Reserva } from '../dominio/reserva';

interface FilaReserva extends Record<string, unknown> {
  readonly reservaId: string;
  readonly numero: number;
  readonly tipoId: string;
  readonly personas: number;
  readonly huespedId: string | null;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly total: string;
}

/** El total es la suma de sus noches; como texto, para no pasar por number. */
const reservas = (resto: SQL): SQL => sql`
  SELECT r.id AS "reservaId", r.numero, r.tipo_id AS "tipoId", r.personas, r.huesped_id AS "huespedId",
         e.entrada::text, e.salida::text,
         (SELECT sum(n.precio)::text FROM noches_reserva n
           WHERE n.empresa_id = r.empresa_id AND n.sede_id = r.sede_id AND n.reserva_id = r.id) AS total
    FROM reservas r
    JOIN estadias e ON e.empresa_id = r.empresa_id AND e.sede_id = r.sede_id AND e.reserva_id = r.id
   WHERE r.empresa_id = public.app_empresa_id() AND r.sede_id = public.app_sede_id() ${resto}`;

export async function leerReserva(tx: Transaccion, reservaId: string): Promise<Reserva | null> {
  const { rows } = await tx.execute<FilaReserva>(reservas(sql`AND r.id = ${reservaId}`));
  return rows[0] ? aReserva(rows[0]) : null;
}

/** Sin la condición del cursor en la primera página: comparar con null no usaría bien el índice. */
export async function leerUltimas(
  tx: Transaccion,
  antesDe: number | null,
  maximo: number,
): Promise<readonly Reserva[]> {
  const desde = antesDe === null ? sql`` : sql`AND r.numero < ${antesDe}`;
  const { rows } = await tx.execute<FilaReserva>(
    reservas(sql`${desde} ORDER BY r.numero DESC LIMIT ${maximo}`),
  );
  return rows.map(aReserva);
}

function aReserva({ total, ...fila }: FilaReserva): Reserva {
  const leido = Dinero.deTexto(total);
  if (!leido.ok) throw new Error('La base devolvió un total ilegible');
  return { ...fila, total: leido.valor };
}
