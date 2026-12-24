import { Dinero } from '@gesthor/dominio';
import { expect } from 'vitest';
import type { PedidoDeCambio } from '../../../src/modulos/reservas/aplicacion/cambiar-estadia';
import { cambiosEnMemoria } from './cambios-en-memoria';
import { ANA, quien, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Mover una reserva y cambiarle las fechas (#85): Doble a $ 180.000, del 10 al 12 de enero, gratis hasta el 9. */
export const [ID, H101, H102, SUITE] = [uuid(1), uuid(101), uuid(102), uuid(201)] as const;
export let sede: ReturnType<typeof sedeEnMemoria>;
let cambios: ReturnType<typeof cambiosEnMemoria>;
export const LUGAR = { habitacionId: H101, entrada: '2027-01-10', salida: '2027-01-12' };
export const vender = (cambio: object = {}) =>
  sede.crear.ejecutar(quien, {
    ...{
      reservaId: ID,
      tipoId: uuid(1),
      ...LUGAR,
      personas: 2,
      huespedId: ANA,
      planId: null,
      companiaId: null,
    },
    ...{ totalVisto: '360000.00', ...cambio },
  });
export const mover = async (pedido: Partial<PedidoDeCambio>, conPin = false) => {
  const r = await cambios.ejecutar(
    quien,
    { reservaId: ID, ...LUGAR, versionVista: 1, totalVisto: null, ...pedido },
    conPin,
  );
  if (r.ok) return [r.valor.entrada, r.valor.salida, r.valor.total.aTexto()].join(' ');
  return typeof r.error === 'string' ? r.error : r.error.codigo;
};
export const cotizar = async (pedido: Partial<typeof LUGAR>, soloVigentes = false) => {
  const r = await cambios.cotizar(quien, ID, { ...LUGAR, ...pedido }, soloVigentes);
  if (!r.ok) return r.error.codigo;
  const { total, totalAntes, ...resto } = r.valor;
  return { ...resto, total: total.aTexto(), totalAntes: totalAntes.aTexto() };
};
export const subirTarifa = () => {
  sede.tarifas.base[0] = { ...sede.tarifas.base[0]!, precio: Dinero.dePesos(200_000n) };
};
/** Antes de cada prueba: la sede desde cero, con esa reserva vendida. */
export async function preparar(): Promise<void> {
  sede = sedeEnMemoria();
  cambios = cambiosEnMemoria(sede);
  expect((await vender()).ok).toBe(true);
}
export const alargar = { salida: '2027-01-13' };
