import { randomBytes } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { apoyoGestion } from './apoyo-gestion';
import { armarSesionesPg, codigo } from './apoyo-sesiones';

/** Un dueño restablece la verificación de alguien de su hotel (#176), y solo de su hotel. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const g = apoyoGestion(s);

describe('restablecer la verificación de otro', () => {
  it('el dueño la restablece: sus sesiones se cierran y al entrar vuelve a conectar la app', async () => {
    const d = await g.duena();
    const admin = await g.administrador(d.empresaId);
    const r = await g.gestionar.restablecer(d.ctx, admin.miembroId, g.conApp(d.secreto));
    expect(r.ok).toBe(true);
    expect(await s.autenticar.ejecutar(admin.token)).toBeNull();
    const entrada = await g.f.entrarConContrasena(admin.correo);
    expect(entrada.tipo).toBe('inscribir-segundo-factor');
    const { rows } = await s.admin.pool.query<{ tipo: string; usuario_id: string }>(
      `SELECT tipo, usuario_id FROM plataforma.outbox
        WHERE empresa_id = $1 AND tipo = 'identidad.segundo-factor-restablecido'`,
      [d.empresaId],
    );
    expect(rows).toEqual([
      { tipo: 'identidad.segundo-factor-restablecido', usuario_id: d.cuentaId },
    ]);
  });

  it('un administrador no puede, ni a sí mismo el dueño, ni a alguien de otro hotel', async () => {
    const d = await g.duena();
    const admin = await g.administrador(d.empresaId);
    const otroHotel = await g.duena();
    const ajeno = await g.administrador(otroHotel.empresaId);
    expect(
      codigo(await g.gestionar.restablecer(admin.ctx, d.ctx.cuentaId, g.conApp(admin.secreto))),
    ).toBe('equipo.sin_permiso');
    const { rows } = await s.admin.pool.query<{ id: string }>(
      'SELECT id FROM miembros WHERE empresa_id = $1 AND cuenta_id = $2',
      [d.empresaId, d.cuentaId],
    );
    expect(codigo(await g.gestionar.restablecer(d.ctx, rows[0]!.id, g.conApp(d.secreto)))).toBe(
      'equipo.a_si_mismo',
    );
    expect(
      codigo(await g.gestionar.restablecer(d.ctx, ajeno.miembroId, g.conApp(d.secreto, 1))),
    ).toBe('equipo.miembro_no_encontrado');
  });

  it('una cuenta que también está en otro hotel no se restablece desde aquí', async () => {
    const d = await g.duena();
    const admin = await g.administrador(d.empresaId);
    const otroHotel = await g.duena();
    await s.admin.pool.query(
      `INSERT INTO plataforma.pertenencias (cuenta_id, empresa_id, activa) VALUES ($1, $2, false)`,
      [admin.cuentaId, otroHotel.empresaId],
    );
    expect(codigo(await g.gestionar.restablecer(d.ctx, admin.miembroId, g.conApp(d.secreto)))).toBe(
      'equipo.cuenta_compartida',
    );
  });

  it('a quien su rol ya no se la exige (degradado o dado de baja) no se le quita, y el freno no se cierra', async () => {
    const d = await g.duena();
    const admin = await g.administrador(d.empresaId);
    await s.admin.pool.query(`UPDATE roles_sede SET rol = 'recepcion' WHERE miembro_id = $1`, [
      admin.miembroId,
    ]);
    for (let i = 0; i < 6; i++) {
      expect(
        codigo(await g.gestionar.restablecer(d.ctx, admin.miembroId, g.conApp(d.secreto, i % 2))),
      ).toBe('equipo.sin_verificacion');
    }
    expect(await g.gestionar.estado(admin.ctx)).toMatchObject({ activa: true });
  });

  it('sin reautenticar no se restablece nada', async () => {
    const d = await g.duena();
    const admin = await g.administrador(d.empresaId);
    const mal = {
      contrasena: 'una frase muy segura',
      codigo: { tipo: 'app', codigo: '000000' } as const,
    };
    expect(codigo(await g.gestionar.restablecer(d.ctx, admin.miembroId, mal))).toBe(
      'cuenta.reautenticacion_invalida',
    );
    expect(await g.gestionar.estado(admin.ctx)).toMatchObject({ activa: true });
  });

  it('gesthor_app no ejecuta las funciones nuevas', async () => {
    await expect(
      s.app.pool.query(`SELECT plataforma.restablecer_segundo_factor($1, 'x', $2, 1, NULL)`, [
        '00000000-0000-0000-0000-000000000001',
        randomBytes(48),
      ]),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
