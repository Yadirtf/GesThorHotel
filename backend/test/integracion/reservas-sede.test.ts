import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { RepositorioSedesPg } from '../../src/modulos/empresas/infraestructura/repositorio-sedes-pg';
import { codigo, hotelNuevo, s, tipos } from './apoyo-habitaciones';
import { crear, dia, ejecutor, hotel, pedido, tipoCon } from './apoyo-reservas';

/** Lo que ya tiene reservas no se apaga ni se elimina (#80, ADR-0017), tampoco a la vez que se vende. */
const sedes = new RepositorioSedesPg(ejecutor);
const estadoSede = (quien: Solicitante, sedeId: string, estado: 'activa' | 'inactiva') =>
  sedes.cambiar(contextoDe(quien), async (c) => {
    await c.cambiarEstado(sedeId, estado);
    return { ok: true as const, valor: null };
  });

describe('sede y tipo con reservas', () => {
  it('una sede con noches desde hoy no se desactiva, ni desde otra; con solo pasadas sí', async () => {
    const otro = await hotelNuevo();
    const [centro, playa] = [otro.centro.acceso.sedeActivaId, otro.playa.acceso.sedeActivaId];
    const { tipoId } = await tipoCon(1, otro.centro);
    expect(codigo(await crear.ejecutar(otro.centro, pedido(tipoId)))).toBe('ok');
    for (const quien of [otro.centro, otro.playa]) {
      expect(codigo(await estadoSede(quien, centro, 'inactiva'))).toBe('sede.con_reservas');
    }
    expect(codigo(await estadoSede(otro.centro, playa, 'inactiva'))).toBe('ok');
    await s.admin.pool.query(
      'UPDATE estadias SET entrada = $2, salida = $3 WHERE empresa_id = $1',
      [otro.empresaId, dia(-2), dia(0)],
    );
    expect(codigo(await estadoSede(otro.centro, centro, 'inactiva'))).toBe('ok');
    expect(codigo(await crear.ejecutar(otro.centro, pedido(tipoId)))).toBe('reserva.sede_inactiva');
  });

  it('vender a la vez que se desactiva la sede: nunca queda inactiva y vendida', async () => {
    const otro = await hotelNuevo();
    const centro = otro.centro.acceso.sedeActivaId;
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const { tipoId } = await tipoCon(1, otro.centro);
      const vender = () => crear.ejecutar(otro.centro, pedido(tipoId));
      const apagar = () => estadoSede(otro.playa, centro, 'inactiva');
      const r = await Promise.all(vuelta % 2 ? [vender(), apagar()] : [apagar(), vender()]);
      expect([
        ['ok', 'sede.con_reservas'],
        ['ok', 'reserva.sede_inactiva'],
      ]).toContainEqual(r.map(codigo).sort());
      await s.admin.pool.query('DELETE FROM estadias WHERE empresa_id = $1', [otro.empresaId]);
      await s.admin.pool.query("UPDATE sedes SET estado = 'activa' WHERE id = $1", [centro]);
    }
  });

  it('un tipo que ya se vendió no se elimina, aunque ya no tenga habitaciones', async () => {
    const [vendido, otro] = [await tipoCon(1), await tipoCon(1)];
    expect(codigo(await crear.ejecutar(hotel.centro, pedido(vendido.tipoId)))).toBe('ok');
    await s.admin.pool.query('UPDATE habitaciones SET tipo_id = $2 WHERE id = $1', [
      vendido.ids[0],
      otro.tipoId,
    ]);
    await s.admin.pool.query('DELETE FROM tarifas_base WHERE tipo_id = $1', [vendido.tipoId]);
    expect(codigo(await tipos.eliminar(hotel.centro, vendido.tipoId))).toBe(
      'tipo_habitacion.con_reservas',
    );
  });
});
