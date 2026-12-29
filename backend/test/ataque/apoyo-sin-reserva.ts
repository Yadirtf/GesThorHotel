import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { atacadas } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { niega, sinFuga } from './apoyo-llegadas';
import { RESERVAS } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a llegar sin reserva (#103): pedidos legítimos y foto de todo lo que escribe. */
export const SIN_RESERVA = `${RESERVAS}/con-llegada`;

/** Dos noches desde hoy a $ 120.000, como `enVenta`. */
export const pedido = (
  tipoId: string,
  habitacionId: string,
  cambios: Record<string, unknown> = {},
) => ({
  ...{ reservaId: randomUUID() as string, llegadaId: randomUUID() as string },
  ...{ tipoId: tipoId as unknown, habitacionId: habitacionId as unknown },
  ...{ entrada: dia(0) as unknown, salida: dia(2) as unknown, personas: 2 as unknown },
  ...{ huespedId: null as unknown, totalVisto: '240000.00' as unknown },
  ...cambios,
});
export type Pedido = ReturnType<typeof pedido>;

export const recibir = (llamar: Llamar, cuerpo: unknown): Promise<Respuesta> =>
  llamar('POST', SIN_RESERVA, cuerpo);

export const paraHoy = (llamar: Llamar, cambios: Record<string, string> = {}) => {
  const consulta = { entrada: dia(0), salida: dia(2), personas: '2', ...cambios };
  return llamar('GET', `${SIN_RESERVA}?${new URLSearchParams(consulta).toString()}`);
};
export interface Ofrecida {
  readonly habitacionId: string;
  readonly numero: string;
  readonly estado: string;
  readonly lista: boolean;
}
export const ofrecidas = (r: Respuesta) => (r.json?.habitaciones ?? []) as Ofrecida[];

/** Lo recibe (falla la prueba si no da 201). */
export async function recibido(llamar: Llamar, tipoId: string, habitacionId: string, cambios = {}) {
  const p = pedido(tipoId, habitacionId, cambios);
  const r = await recibir(llamar, p);
  sinFuga(r, 201, 'recibir');
  return { p, r, numero: r.json!.numero as number };
}

/** Cuánto quedó escrito con ese id: [reserva, noches, estadía, estadía con llegada, llegada, eventos]. */
export async function rastro(reservaId: string): Promise<number[]> {
  const [r] = await consultar<{ n: number[] }>(
    `SELECT ARRAY[(SELECT count(*) FROM reservas WHERE id = $1::uuid),
                  (SELECT count(*) FROM noches_reserva WHERE reserva_id = $1::uuid),
                  (SELECT count(*) FROM estadias WHERE reserva_id = $1::uuid),
                  (SELECT count(llegada_id) FROM estadias WHERE reserva_id = $1::uuid),
                  (SELECT count(*) FROM llegadas WHERE reserva_id = $1::uuid),
                  (SELECT count(*) FROM plataforma.outbox WHERE carga->>'reservaId' = $1::text)]::int[] AS n`,
    [reservaId],
  );
  return r!.n;
}
export const NADA = [0, 0, 0, 0, 0, 0];
/** Dos noches, con sus dos eventos: vendida y recibida. */
export const COMPLETA = [1, 2, 1, 1, 1, 2];

/** Lo rechaza con ese código y no queda ni un pedazo. */
export async function noRecibe(llamar: Llamar, p: Pedido, codigo: string): Promise<Respuesta> {
  const r = await recibir(llamar, p);
  niega(r, codigo);
  expect(await rastro(p.reservaId), codigo).toEqual(NADA);
  return r;
}

const TABLAS = ['reservas', 'noches_reserva', 'estadias', 'llegadas', 'politicas_sede'];
const foto = () =>
  consultar(
    `${[...TABLAS, 'estados_habitacion'].map((t) => `SELECT '${t}' AS t, to_jsonb(x)::text AS fila FROM ${t} x WHERE empresa_id = ANY($1)`).join(' UNION ALL ')}
      UNION ALL SELECT 'evento', id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo LIKE 'reservas.%' ORDER BY 1, 2`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` puede vender, entregar ni avisar nada. */
export async function sinRecibir(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Reservas sin estadía, o con un check-in que nadie deshizo y la estadía no señala. Siempre 0. */
export const aMedias = async (): Promise<number> =>
  (
    await consultar(
      `SELECT 1 FROM reservas r WHERE empresa_id = ANY($1)
          AND (NOT EXISTS (SELECT 1 FROM estadias e WHERE e.reserva_id = r.id)
            OR EXISTS (SELECT 1 FROM llegadas l JOIN estadias e USING (reserva_id)
                        WHERE l.reserva_id = r.id AND e.llegada_id IS NULL AND NOT EXISTS (
                          SELECT 1 FROM plataforma.outbox o WHERE o.tipo = 'reservas.llegada-deshecha'
                             AND o.carga->>'reservaId' = r.id::text)))`,
      [atacadas()],
    )
  ).length;
/** Los números de la sede, en orden: seguidos desde 1001. */
export async function seguidos(sedeId: string): Promise<void> {
  const filas = await consultar<{ numero: number }>(
    'SELECT numero FROM reservas WHERE sede_id = $1 ORDER BY numero',
    [sedeId],
  );
  expect(filas.map((f) => f.numero)).toEqual(filas.map((_, i) => 1001 + i));
}
/** Lo que nunca debe quedar en el registro tras una carrera. */
export const FALLO_DEL_SERVIDOR = /deadlock|40P01|55P03|40001|"level":(50|60)|"estado":500/;
