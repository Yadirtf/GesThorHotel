import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Medio } from '../../src/modulos/folios/dominio/movimiento';
import { caja, conteo, type explicada } from './apoyo-caja';
import { type cuenta, f, pesos, saldos } from './apoyo-repartos';

/** Cobrar, anular y cerrar sobre la base real (#97). */
export type Cuenta = Awaited<ReturnType<typeof cuenta>>;
export const TODO = 245_001n;
interface Opciones {
  readonly monto?: bigint;
  readonly visto?: bigint;
  readonly medio?: Medio;
  readonly desde?: typeof f;
}
export async function intentar(
  quien: Solicitante,
  c: Cuenta,
  { monto = 100_000n, visto = TODO, medio = 'efectivo', desde = f }: Opciones = {},
) {
  const id = randomUUID() as string;
  const r = await desde.pagar.ejecutar(quien, {
    ...{ movimientoId: id, reservaId: c.id, medio, cuenta: 1 },
    ...{ monto: pesos(monto), saldoVisto: pesos(visto) },
  });
  return { id, como: saldos(r) };
}
export async function pagar(quien: Solicitante, c: Cuenta, opciones: Opciones = {}) {
  const { monto = 100_000n, visto = TODO } = opciones;
  const { id, como } = await intentar(quien, c, opciones);
  expect(como).toBe(`${visto - monto}.00`);
  return id;
}
export const anular = (quien: Solicitante, c: Cuenta, movimientoId: string) =>
  f.anular.ejecutar(
    quien,
    c.id,
    { movimientoId, tipo: 'pago', motivo: 'no-recibido' },
    { autoriza: true, tambienPropios: true },
  );
export const cerrar = (
  quien: Solicitante,
  turnoId: string,
  contado = conteo(),
  diferencias: readonly ReturnType<typeof explicada>[] = [],
  supervisa = false,
  desde = caja,
) => desde.cerrar.ejecutar(quien, { turnoId, contado, diferencias }, supervisa);
