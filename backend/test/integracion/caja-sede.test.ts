import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { RepositorioSedesPg } from '../../src/modulos/empresas/infraestructura/repositorio-sedes-pg';
import { caja, conCaja, conteo } from './apoyo-caja';
import { codigo, s } from './apoyo-habitaciones';
import { ejecutor, hotel } from './apoyo-reservas';

/** La caja y su sede sobre la base real (#97, ADR-0030). */
const sedes = new RepositorioSedesPg(ejecutor);
const cambiarPlaya = (quien: Solicitante, estado: 'activa' | 'inactiva') =>
  sedes.cambiar(contextoDe(quien), async (c) => {
    await c.cambiarEstado(hotel.playa.acceso.sedeActivaId, estado);
    return { ok: true as const, valor: null };
  });

describe('la sede de una caja', () => {
  it('no se desactiva mientras tenga una abierta, ni desde otra sede', async () => {
    const { quien, turnoId } = await conCaja(0n, hotel.playa);
    for (const desde of [hotel.playa, hotel.centro]) {
      expect(codigo(await cambiarPlaya(desde, 'inactiva'))).toBe('sede.con_cajas_abiertas');
    }
    await caja.cerrar.ejecutar(quien, { turnoId, contado: conteo(), diferencias: [] }, false);
    expect(codigo(await cambiarPlaya(hotel.centro, 'inactiva'))).toBe('ok');
    expect(codigo(await cambiarPlaya(hotel.centro, 'activa'))).toBe('ok');
  });

  it('con muchas olvidadas, cada quien sigue viendo la suya y se nombran veinte', async () => {
    await s.admin.pool.query(
      `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, abierto_en, base)
       SELECT m.empresa_id, $2, gen_random_uuid(), m.cuenta_id, now() - interval '3 days', 0
         FROM miembros m WHERE m.empresa_id = $1
       ON CONFLICT DO NOTHING`,
      [hotel.empresaId, hotel.centro.acceso.sedeActivaId],
    );
    const { quien, turnoId } = await conCaja();
    const vista = await caja.consultar.mia(quien);
    expect(vista.abierta?.id).toBe(turnoId);
    expect(vista.otrasAbiertas.length).toBeLessThanOrEqual(20);
  });
});
