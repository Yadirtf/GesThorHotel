import { randomBytes } from 'node:crypto';
import { describe, expect, inject, it } from 'vitest';
import { activar, cuentaNueva, desafioDe, enBase, entrarCon } from './apoyo-segundo-factor';
import { conCookie, deLaApp, ipNueva, pedir } from './cliente';

/** Sesiones de contraseña sola de quien ahora debe dar el código (#62): ascensos y sesiones anteriores. */
const reclamos = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as Record<
    string,
    unknown
  >;
const renovar = (refresh: string) =>
  pedir('POST', '/api/v1/sesion/renovar', {
    cabeceras: { ...deLaApp(), ...conCookie(refresh) },
    desde: ipNueva(),
  });
const ascender = (cuentaId: string) =>
  enBase(
    `UPDATE roles_sede SET rol = 'administrador'
      WHERE miembro_id = (SELECT id FROM miembros WHERE cuenta_id = $1)`,
    [cuentaId],
  );

describe('quien asciende a administradora pierde la sesión de contraseña sola', () => {
  it('el refresh viejo (método pwd) ya no renueva y entrar exige inscribir', async () => {
    const c = await cuentaNueva('recepcion');
    const r = await entrarCon(c.usuario, c.contrasena);
    expect(r.json?.estado).toBe('abierta');
    expect(reclamos(r.json?.tokenAcceso as string).amr).toEqual(['pwd']);
    await ascender(c.cuentaId);
    const renovada = await renovar(r.refresh ?? '');
    expect(renovada.estado).toBe(401);
    expect(renovada.json?.tokenAcceso).toBeUndefined();
    desafioDe(await entrarCon(c.usuario, c.contrasena), 'inscribir-segundo-factor');
  });

  it('una sesión pwd de una dueña con app (anterior a #62) no se renueva', async () => {
    const [cuenta] = await enBase<{ cuenta_id: string; empresa_id: string }>(
      `SELECT m.cuenta_id, m.empresa_id FROM miembros m WHERE m.es_dueno
         AND EXISTS (SELECT 1 FROM plataforma.segundos_factores f WHERE f.cuenta_id = m.cuenta_id) LIMIT 1`,
    );
    const sesionVieja = async (metodo: string) => {
      const refresh = randomBytes(32).toString('base64url');
      await enBase(
        `INSERT INTO plataforma.sesiones (cuenta_id, empresa_id, hash_refresh, metodo, vence_en)
         VALUES ($1, $2, sha256(convert_to($3, 'UTF8')), $4, now() + interval '1 day')`,
        [cuenta!.cuenta_id, cuenta!.empresa_id, refresh, metodo],
      );
      return refresh;
    };
    const r = await renovar(await sesionVieja('pwd'));
    expect(r.estado).toBe(401);
    expect(r.json?.tokenAcceso).toBeUndefined();
    // Testigo: la misma sesión abierta con código sí se renueva, así que el 401 es por la contraseña sola.
    expect((await renovar(await sesionVieja('otp'))).estado).toBe(200);
  });

  it('la recepción (sin rol que lo exija) sigue entrando con contraseña y no puede activar nada', async () => {
    const c = await cuentaNueva('recepcion');
    const r = await entrarCon(c.usuario, c.contrasena);
    expect(r.json?.estado).toBe('abierta');
    expect((await activar({ desafio: r.refresh?.slice(0, 43), codigo: '123456' })).estado).toBe(
      401,
    );
  });

  it('el token de acceso de contraseña sola deja de valer en cuanto asciende (sin esperar 10 min)', async () => {
    const c = await cuentaNueva('recepcion');
    const r = await entrarCon(c.usuario, c.contrasena);
    expect(r.json?.estado).toBe('abierta');
    const cabeceras = {
      Authorization: `Bearer ${r.json?.tokenAcceso as string}`,
      'X-Gesthor-Sede': inject('entorno').hotelA.sedeId,
    };
    expect((await pedir('GET', '/api/v1/equipo', { cabeceras, desde: ipNueva() })).estado).toBe(
      403,
    );
    await ascender(c.cuentaId);
    // Ya es administradora y aún no dio ningún código: su token de contraseña sola no puede administrar.
    const equipo = await pedir('GET', '/api/v1/equipo', { cabeceras, desde: ipNueva() });
    expect(equipo.estado).toBe(401);
    expect(equipo.json?.miembros).toBeUndefined();
  });
});
