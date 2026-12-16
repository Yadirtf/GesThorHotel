import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { armarPurgaInvitaciones, type Hotel } from './apoyo-purga-invitaciones';
import { armarSesionesPg } from './apoyo-sesiones';

/** Retiro de invitaciones vencidas (#170) contra PostgreSQL real, con los roles de producción. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const p = armarPurgaInvitaciones(s);

let hotel: Hotel;
beforeAll(async () => {
  hotel = await s.registrarCuenta();
});

describe('retiro de invitaciones vencidas', () => {
  it('retira las vencidas hace más de 30 días, libera su usuario y deja el evento', async () => {
    const vieja = await p.invitar(hotel, 'Rosa Vieja');
    const casi = await p.invitar(hotel, 'Luis Casi');
    const vigente = await p.invitar(hotel, 'Ana Vigente');
    await p.vencer(vieja.invitacionId, '31 days');
    await p.vencer(casi.invitacionId, '29 days');
    expect(await p.purgar()).toBeGreaterThanOrEqual(1);
    expect(await p.estado(vieja.invitacionId)).toEqual({
      estado: 'anulada',
      enlaces: 0,
      usuarios: 0,
    });
    expect(await p.estado(casi.invitacionId)).toEqual({
      estado: 'pendiente',
      enlaces: 1,
      usuarios: 1,
    });
    expect(await p.estado(vigente.invitacionId)).toEqual({
      estado: 'pendiente',
      enlaces: 1,
      usuarios: 1,
    });
    const { rows } = await s.admin.pool.query(
      `SELECT empresa_id, sede_id, usuario_id, carga FROM plataforma.outbox
        WHERE tipo = 'empresas.invitacion-anulada' AND carga ->> 'invitacionId' = $1`,
      [vieja.invitacionId],
    );
    expect(rows).toEqual([
      {
        empresa_id: hotel.empresaId,
        sede_id: hotel.sedeId,
        usuario_id: '00000000-0000-0000-0000-000000000000',
        carga: { invitacionId: vieja.invitacionId, motivo: 'vencida' },
      },
    ]);
    // El usuario liberado se puede volver a reservar.
    expect((await p.invitar(hotel, 'Rosa Vieja')).usuario).toBe(vieja.usuario);
  });

  it('respeta el lote y no acepta una fecha más reciente que 30 días ni un lote fuera de rango', async () => {
    const a = await p.invitar(hotel, 'Marta Lote');
    const b = await p.invitar(hotel, 'Pedro Lote');
    await p.vencer(a.invitacionId, '40 days');
    await p.vencer(b.invitacionId, '40 days');
    expect(await p.purgar(1)).toBe(1);
    expect(await p.purgar(1)).toBe(1);
    await expect(p.repositorio.retirarVencidas(new Date(), 10)).rejects.toThrow();
    await expect(p.purgar(0)).rejects.toThrow();
  });

  it('borra los enlaces ya usados pasado el mismo plazo', async () => {
    const enlace = await p.invitar(hotel, 'Sofía Usada');
    await p.vencer(enlace.invitacionId, '45 days');
    await s.admin.pool.query(
      `UPDATE plataforma.tokens_invitacion SET usado_en = now() - interval '40 days' WHERE invitacion_id = $1`,
      [enlace.invitacionId],
    );
    await p.purgar();
    const { rows } = await s.admin.pool.query(
      'SELECT 1 FROM plataforma.tokens_invitacion WHERE invitacion_id = $1',
      [enlace.invitacionId],
    );
    expect(rows).toHaveLength(0);
  });

  it('salta la invitación que alguien gestiona: no espera ni choca, y la retira en la vuelta siguiente', async () => {
    const enlace = await p.invitar(hotel, 'Carla Ocupada');
    await p.vencer(enlace.invitacionId, '35 days');
    // Como anular o reenviar: la invitación bloqueada y, después, su enlace.
    const gestor = await s.admin.pool.connect();
    try {
      await gestor.query('BEGIN');
      await gestor.query('SELECT 1 FROM invitaciones WHERE id = $1 FOR UPDATE', [
        enlace.invitacionId,
      ]);
      const limite = new Promise((_, rechazar) =>
        setTimeout(() => rechazar(new Error('esperó')), 3000),
      );
      await Promise.race([p.purgar(), limite]);
      expect((await p.estado(enlace.invitacionId))?.estado).toBe('pendiente');
      await gestor.query('ROLLBACK');
    } finally {
      gestor.release();
    }
    await p.purgar();
    expect((await p.estado(enlace.invitacionId))?.estado).toBe('anulada');
  });
});
