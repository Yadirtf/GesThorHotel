import { expect } from 'vitest';
import { cargar, consumo, folioDe, pagar, pago, sinFuga } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a dividir la cuenta (#96): pedidos legítimos y las cuentas que siempre se cumplen. */
export type Cargo = readonly [consumoId: string | null, ...porcentajes: number[]];

export const reparto = (versionVista: unknown, ...cargos: readonly Cargo[]) => ({
  versionVista,
  cargos: cargos.map(([consumoId, ...porcentajes]) => ({ consumoId, porcentajes })),
});
export const rutaReparto = (reservaId: string) => `${folioDe(reservaId)}/repartos`;
export const enviar = (llamar: Llamar, reservaId: string, cuerpo: unknown) =>
  llamar('POST', rutaReparto(reservaId), cuerpo);
export const repartir = (llamar: Llamar, id: string, version: number, ...cargos: Cargo[]) =>
  enviar(llamar, id, reparto(version, ...cargos));

/** Falla la prueba si no lo guarda. */
export async function repartida(llamar: Llamar, id: string, version: number, ...cargos: Cargo[]) {
  const r = await repartir(llamar, id, version, ...cargos);
  sinFuga(r, 200, `repartir ${JSON.stringify(cargos).slice(0, 80)}`);
  expect(r.json?.versionReparto).toBe(version + 1);
  cuadra(r);
  return r;
}
/** Agrega un consumo a la cuenta 1 y devuelve su id. */
export async function consumido(llamar: Llamar, id: string, monto = '5000.00'): Promise<string> {
  const uno = consumo({ monto });
  sinFuga(await cargar(llamar, id, uno), 200, 'consumo');
  return uno.movimientoId;
}
/** Paga todo o una parte de esa cuenta. */
export const pagarCuenta = (
  llamar: Llamar,
  id: string,
  cuenta: number,
  saldoVisto: string,
  monto = saldoVisto,
) => pagar(llamar, id, pago({ cuenta, saldoVisto, monto }));

const pesos = (texto: unknown): bigint => BigInt(String(texto).replace('.', ''));
/** Los saldos de cada cuenta, sin decimales. */
export const saldos = (r: Respuesta): number[] =>
  ((r.json?.cuentas ?? []) as { saldo: string }[]).map((c) => Number(pesos(c.saldo) / 100n));

/** Ni un peso creado ni perdido: los saldos suman el de la reserva, que es lo cobrado menos lo pagado. */
export function cuadra(r: Respuesta): void {
  const j = r.json as {
    saldo: string;
    penalidad: string | null;
    cuentas: { numero: number; saldo: string }[];
    totales: { alojamiento: string; consumos: string; pagos: string; trasladado: string };
    repartoHospedaje: number[];
  };
  const suma = j.cuentas.reduce((total, c) => total + pesos(c.saldo), 0n);
  expect(suma, r.texto).toBe(pesos(j.saldo));
  const { alojamiento, consumos, pagos, trasladado } = j.totales;
  const debido = pesos(alojamiento) + pesos(j.penalidad ?? '0.00') + pesos(consumos);
  expect(debido - pesos(pagos) - pesos(trasladado), r.texto).toBe(suma);
  for (const c of j.cuentas) expect(c.saldo).toMatch(/\.00$/);
  expect(j.cuentas.map((c) => c.numero)).toEqual(j.cuentas.map((_, i) => i + 1));
  expect(j.repartoHospedaje).toHaveLength(j.cuentas.length);
  expect(j.repartoHospedaje.reduce((a, b) => a + b, 0)).toBe(100);
}

/** Versiones guardadas, renglones y eventos de repartir en esa reserva, como superusuario. */
export async function guardados(reservaId: string): Promise<[number, number, number]> {
  const [r] = await consultar<{ v: number; n: number; e: number }>(
    `SELECT count(DISTINCT version)::int AS v, count(*)::int AS n,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo = 'folios.cuenta-repartida' AND carga->>'reservaId' = $1::text) AS e
       FROM repartos_folio WHERE reserva_id = $1::uuid`,
    [reservaId],
  );
  return [r!.v, r!.n, r!.e];
}
