import type { Resultado } from '@gesthor/dominio';
import { expect } from 'vitest';
import { sedeVendiblePg } from '../../src/modulos/empresas/infraestructura/sede-vendible-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import {
  CambiarEstadia,
  type PedidoDeCambio,
} from '../../src/modulos/reservas/aplicacion/cambiar-estadia';
import { PrecioDeLasNoches } from '../../src/modulos/reservas/aplicacion/precio-del-cambio';
import { RepositorioCambiosPg } from '../../src/modulos/reservas/infraestructura/repositorio-cambios-pg';
import { codigo, s } from './apoyo-habitaciones';
import { crear, dia, hotel, nombrar, otroEjecutor, pedido, precios } from './apoyo-reservas';

/** Mover y cambiar fechas sobre la base real (#85). */
const instancia = () =>
  new CambiarEstadia(
    new RepositorioCambiosPg(otroEjecutor(), habitacionesVendiblesPg, sedeVendiblePg),
    new PrecioDeLasNoches(precios),
    nombrar,
    { ahora: () => new Date() },
  );
export const [cambiar, otroProceso] = [instancia(), instancia()];

export async function vendida(tipoId: string, habitacionId: string, desde = 10, hasta = 12) {
  const p = { ...pedido(tipoId, desde, hasta), habitacionId };
  expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('ok');
  return p.reservaId;
}
export const a = (
  reservaId: string,
  habitacionId: string,
  desde = 10,
  hasta = 12,
): PedidoDeCambio => ({
  ...{ reservaId, habitacionId, entrada: dia(desde), salida: dia(hasta) },
  ...{ versionVista: 1, totalVisto: null },
});
export const guardado = async (reservaId: string) => {
  const { rows } = await s.admin.pool.query<Record<string, unknown>>(
    `SELECT e.habitacion_id AS habitacion, e.version,
            (SELECT array_agg(n.fecha::text || ' ' || n.precio ORDER BY n.fecha) FROM noches_reserva n
              WHERE n.reserva_id = e.reserva_id) AS noches,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo = 'reservas.estadia-cambiada' AND carga ->> 'reservaId' = $1::text) AS eventos
       FROM estadias e WHERE e.reserva_id = $1::uuid`,
    [reservaId],
  );
  return rows[0];
};
export const codigoDe = (r: Resultado<unknown, string | { codigo: string }>): string =>
  r.ok ? 'ok' : typeof r.error === 'string' ? r.error : r.error.codigo;
export const subirTarifa = (tipoId: string) =>
  s.admin.pool.query('UPDATE tarifas_base SET precio = 150000 WHERE tipo_id = $1', [tipoId]);
