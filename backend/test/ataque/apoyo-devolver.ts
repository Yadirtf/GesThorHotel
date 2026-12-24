import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { cancelar, cuerpo, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { sinFuga as sinFugaAnular } from './apoyo-anular';
import { cajasAbiertas, desdeHoy, folioDe, pagar, pago } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { vendida } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a devolver dinero (#236): cuentas a favor, pedidos legítimos y lo que quedó anotado. */
export const CAMBIO = 'folio.a_favor_cambio';
export const DE_MAS = 'folio.devolucion_mayor_a_favor';
export const EN_USO = 'folio.id_en_uso';
export const PIDE = 'folio.devolver_pide_autorizacion';

/** Ni nombres de la base ni, en un rechazo, nada de la cuenta. */
export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaAnular(r, estado, muestra);
  if (estado !== 200)
    expect(r.texto, muestra).not.toMatch(/"saldo"|"movimientos"|"cuentas"|192000|240000/);
}
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
}

export const devolucion = (cambios: Record<string, unknown> = {}) => ({
  movimientoId: randomUUID() as string,
  medio: 'efectivo' as unknown,
  monto: '192000.00' as unknown,
  cuenta: 1 as unknown,
  aFavorVisto: '192000.00' as unknown,
  ...cambios,
});
export const rutaDevolver = (reservaId: string) => `${folioDe(reservaId)}/devoluciones`;
export const devolverSinAbrir = (
  llamar: Llamar,
  reservaId: string,
  cuerpo: unknown = devolucion(),
) => llamar('POST', rutaDevolver(reservaId), cuerpo);
export async function devolver(...pedido: Parameters<typeof devolverSinAbrir>) {
  await cajasAbiertas(pedido[1]);
  return devolverSinAbrir(...pedido);
}

/** Pagó $ 240.000 y canceló con un cobro de $ 48.000: quedan $ 192.000 a favor en la cuenta 1. */
export async function aFavor(llamar: Llamar, tipoId: string) {
  const id = await desdeHoy(llamar, tipoId);
  const abono = pago();
  sinFuga(await pagar(llamar, id, abono), 200, 'pagar');
  sinFuga(await cancelar(llamar, id, '48000.00'), 200, 'cancelar');
  return { id, abono };
}

/** Pagó tres noches lejanas y se quedó con dos: $ 120.000 a favor y la reserva sigue en pie. */
export async function acortada(
  llamar: Llamar,
  tipoId: string,
  habitacionId: string,
  desde: number,
) {
  const fechas = { habitacionId, entrada: dia(desde), salida: dia(desde + 3) };
  const { p } = await vendida(llamar, tipoId, { ...fechas, totalVisto: '360000.00' });
  const todo = pago({ monto: '360000.00', saldoVisto: '360000.00' });
  sinFuga(await pagar(llamar, p.reservaId, todo), 200, 'pagar tres noches');
  const corta = cuerpo(habitacionId, [desde, desde + 2], { totalVisto: '240000.00' });
  sinFuga(await mover(llamar, p.reservaId, corta), 200, 'acortar');
  return p.reservaId;
}

/** Devoluciones, sus anulaciones y los eventos de cada una en esa reserva, como superusuario. */
export async function devueltas(id: string): Promise<[number, number, number, number]> {
  const [r] = await consultar<{ d: number; a: number; ed: number; ea: number }>(
    `SELECT count(*) FILTER (WHERE m.monto < 0 AND m.anula_id IS NULL)::int AS d,
            count(*) FILTER (WHERE m.monto > 0 AND m.anula_id IS NOT NULL)::int AS a,
            (SELECT count(*)::int FROM plataforma.outbox WHERE carga->>'reservaId' = $1::text
                AND tipo = 'folios.devolucion-registrada') AS ed,
            (SELECT count(*)::int FROM plataforma.outbox WHERE carga->>'reservaId' = $1::text
                AND tipo = 'folios.devolucion-anulada') AS ea
       FROM movimientos_folio m WHERE m.reserva_id = $1::uuid AND m.tipo = 'pago'`,
    [id],
  );
  return [r!.d, r!.a, r!.ed, r!.ea];
}
