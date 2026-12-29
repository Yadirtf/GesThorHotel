import { randomUUID } from 'node:crypto';
import type { Fecha } from '@gesthor/dominio';
import { expect } from 'vitest';
import { codigo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { alojable, llegar } from './apoyo-llegadas';
import { conCajaAbierta } from './apoyo-caja-abierta';
import { pesos } from './apoyo-repartos';
import { dia, hotel } from './apoyo-reservas';
import { uno } from './apoyo-salidas';

/** Irse antes de lo reservado, a $ 120.000 la noche (#102). */
export const noches = (n: number) => pesos(120_000n * BigInt(n)).aTexto();
export async function alojado(desde: number, hasta: number, en = hotel.centro) {
  const reserva = await alojable(desde, hasta, en);
  const llegadaId: string = randomUUID();
  const llego = await llegar(reserva.id, { llegadaId, yaEstaba: desde < 0 }, en);
  expect(codigo(llego)).toBe('ok');
  return { ...reserva, llegadaId };
}
export const irse = async (
  reservaId: string,
  cuantas: number,
  salida: Fecha = dia(0),
  desde = uno,
  en = hotel.centro,
  versionVista = 2,
) =>
  codigo(
    await desde.antes.ejecutar(en, {
      reservaId,
      salida,
      totalVisto: noches(cuantas),
      versionVista,
    }),
  );
export const abonar = async (reservaId: string, monto: bigint, saldo: bigint, desde = uno) => {
  await conCajaAbierta(hotel.centro);
  return codigo(
    await desde.pagar.ejecutar(hotel.centro, {
      ...{ movimientoId: randomUUID(), reservaId, medio: 'efectivo', cuenta: 1 },
      ...{ monto: pesos(monto), saldoVisto: pesos(saldo) },
    }),
  );
};
export const quedo = async (reservaId: string) => {
  const [fila] = await filas<{ salida: string; noches: string[]; avisos: number }>(
    `SELECT e.salida::text AS salida,
            (SELECT array_agg(n.fecha::text ORDER BY n.fecha) FROM noches_reserva n WHERE n.reserva_id = e.reserva_id) AS noches,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo = 'folios.salida-anticipada' AND carga ->> 'reservaId' = $1::text) AS avisos
       FROM estadias e WHERE e.reserva_id = $1::uuid`,
    [reservaId],
  );
  return fila!;
};
