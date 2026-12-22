import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { GestionarInvitaciones } from '../../src/modulos/empresas/aplicacion/gestionar-invitaciones';
import { ResolverAcceso } from '../../src/modulos/empresas/aplicacion/resolver-acceso';
import { AccesosPg } from '../../src/modulos/empresas/infraestructura/accesos-pg';
import { InvitacionesPg } from '../../src/modulos/empresas/infraestructura/invitaciones-pg';
import { tokensInvitacion } from '../../src/modulos/empresas/infraestructura/tokens-invitacion';
import { AceptarInvitacion } from '../../src/modulos/identidad/aplicacion/aceptar-invitacion';
import { VerificarCredencial } from '../../src/modulos/identidad/aplicacion/verificar-credencial';
import { armarSesionesPg, CONTRASENA, solicitudPara } from './apoyo-sesiones';
import { CON_CONTRASENA } from './rls/semillas';

/** Invitaciones de punta a punta en PostgreSQL (#61 parte B): invitar, ver, aceptar, reenviar y anular. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const resolver = new ResolverAcceso(new AccesosPg(crearEjecutorIdentidad(s.app)));
const gestionar = new GestionarInvitaciones(
  new InvitacionesPg(ejecutor),
  tokensInvitacion,
  randomUUID,
);
const reloj = { ahora: () => new Date() };
const aceptar = new AceptarInvitacion(
  s.repos.invitaciones,
  s.hasheador,
  new VerificarCredencial({ ...s.repos, hasheador: s.hasheador, reloj, verificador: null }),
  randomUUID,
);
type Hotel = Awaited<ReturnType<typeof s.registrarCuenta>>;
let hotelA: Hotel;
let hotelB: Hotel;
const dueno = async (h: Hotel) => {
  const r = await resolver.ejecutar({ ...h, ...CON_CONTRASENA }, h.sedeId, 'equipo.gestionar');
  if (!r.ok) throw new Error(r.error.codigo);
  return { cuentaId: h.cuentaId, empresaId: h.empresaId, acceso: r.valor };
};
const invitar = async (h: Hotel, nombre = 'Rosa Pérez') => {
  const r = await gestionar.invitar(await dueno(h), {
    nombre,
    roles: [{ sedeId: h.sedeId, rol: 'recepcion' }],
  });
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const nueva = (token: string) => ({
  token,
  tipo: 'nueva' as const,
  nombre: 'Rosa Pérez',
  contrasena: CONTRASENA,
});

beforeAll(async () => {
  hotelA = await s.registrarCuenta();
  hotelB = await s.registrarCuenta();
});

describe('invitaciones en PostgreSQL', () => {
  it('invitar, ver y aceptar con cuenta nueva: entra con su usuario y queda con su rol', async () => {
    const enlace = await invitar(hotelA);
    expect(enlace.usuario).toMatch(/^rosa\.centro\d*$/);
    const vista = await aceptar.consultar(enlace.token);
    expect(vista.ok && vista.valor).toMatchObject({
      empresa: 'Hotel Sesión SAS',
      usuario: enlace.usuario,
      roles: [{ sede: 'Centro', rol: 'recepcion' }],
    });
    expect(await aceptar.aceptar(nueva(enlace.token))).toEqual({
      ok: true,
      valor: { usuario: enlace.usuario },
    });
    const sesion = await s.iniciar.ejecutar(solicitudPara(enlace.usuario.toUpperCase()));
    expect(codigo(sesion)).toBe('ok');
    const { rows } = await s.admin.pool.query(
      `SELECT r.rol FROM roles_sede r JOIN miembros m ON m.empresa_id = r.empresa_id AND m.id = r.miembro_id
        JOIN plataforma.usuarios u ON u.cuenta_id = m.cuenta_id WHERE u.usuario = $1`,
      [enlace.usuario],
    );
    expect(rows).toEqual([{ rol: 'recepcion' }]);
    expect(codigo(await aceptar.aceptar(nueva(enlace.token)))).toBe('invitacion.invalida');
  });

  it('dos hoteles invitan al mismo nombre en la misma sede: usuarios distintos', async () => {
    const [a, b] = await Promise.all([invitar(hotelA, 'Ana Ruiz'), invitar(hotelB, 'Ana Ruiz')]);
    expect(a.usuario).not.toBe(b.usuario);
    expect([a.usuario, b.usuario].every((u) => u.startsWith('ana.centro'))).toBe(true);
  });

  it('dos aceptaciones del mismo enlace a la vez: un solo miembro', async () => {
    const enlace = await invitar(hotelA, 'Doble Clic');
    const r = await Promise.all([
      aceptar.aceptar(nueva(enlace.token)),
      aceptar.aceptar(nueva(enlace.token)),
    ]);
    expect(r.map(codigo).sort()).toEqual(['invitacion.invalida', 'ok']);
  });

  it('reenviar mata el enlace anterior; anular mata el nuevo y libera el usuario', async () => {
    const enlace = await invitar(hotelA, 'Pedro');
    const otro = await gestionar.reenviar(await dueno(hotelA), enlace.invitacionId);
    if (!otro.ok) throw new Error(otro.error.codigo);
    expect(codigo(await aceptar.consultar(enlace.token))).toBe('invitacion.invalida');
    expect(codigo(await aceptar.consultar(otro.valor.token))).toBe('ok');
    expect(codigo(await gestionar.anular(await dueno(hotelA), enlace.invitacionId))).toBe('ok');
    expect(codigo(await aceptar.consultar(otro.valor.token))).toBe('invitacion.invalida');
    const { rows } = await s.admin.pool.query(
      'SELECT 1 FROM plataforma.usuarios WHERE usuario = $1',
      [enlace.usuario],
    );
    expect(rows).toEqual([]);
  });

  it('una cuenta existente se une a otro hotel solo con su contraseña', async () => {
    const enlace = await invitar(hotelB, 'Ana Gómez');
    const conCuenta = (contrasena: string) => ({
      token: enlace.token,
      tipo: 'existente' as const,
      identificador: hotelA.correo,
      contrasena,
      ip: '198.51.100.9',
      ipCliente: '198.51.100.9',
      verificacionHumana: null,
    });
    expect(codigo(await aceptar.aceptar(conCuenta('otra frase cualquiera')))).toBe(
      'sesion.credenciales_invalidas',
    );
    // ADR-0012: con el correo sin confirmar no se une a otro hotel (podría ser un correo ajeno).
    expect(codigo(await aceptar.aceptar(conCuenta(CONTRASENA)))).toBe('invitacion.sin_verificar');
    await s.admin.pool.query(`UPDATE plataforma.cuentas SET estado = 'activa' WHERE id = $1`, [
      hotelA.cuentaId,
    ]);
    expect(await aceptar.aceptar(conCuenta(CONTRASENA))).toEqual({
      ok: true,
      valor: { usuario: null },
    });
    expect(codigo(await s.iniciar.ejecutar(solicitudPara(hotelA.correo)))).toBe(
      'sesion.elegir_empresa',
    );
    const { rows } = await s.admin.pool.query(
      'SELECT 1 FROM plataforma.usuarios WHERE usuario = $1',
      [enlace.usuario],
    );
    expect(rows).toEqual([]);
  });

  it('una invitación de un hotel nunca sirve para entrar al otro', async () => {
    const enlace = await invitar(hotelB, 'Mario');
    const vista = await aceptar.consultar(enlace.token);
    expect(vista.ok && vista.valor.empresa).toBe('Hotel Sesión SAS');
    const ids = await s.admin.pool.query<{ empresa_id: string }>(
      'SELECT empresa_id FROM plataforma.tokens_invitacion WHERE invitacion_id = $1',
      [enlace.invitacionId],
    );
    expect(ids.rows).toEqual([{ empresa_id: hotelB.empresaId }]);
  });
});
