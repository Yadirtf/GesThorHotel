import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  con,
  deDispositivo,
  entrarCon,
  type Marcado,
  marcado,
  renovar,
  type Sesion,
  yo,
} from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import {
  abrirConPin,
  conPin,
  contadores,
  definirPin,
  limpiarPines,
  MI_PIN,
  personaConPin,
  personasEn,
  pinNuevo,
} from './apoyo-pin';
import { invitar, publica } from './apoyo-invitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Una sesión de PIN (#66) después de la baja, el ascenso o un PIN nuevo; y quien trabaja en dos hoteles. */
const { hotelA, hotelB } = inject('entorno');
let dueno: Sesion;
let caja: Marcado;

usarIpsDesde(60);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  dueno = await entrarCon(hotelA);
  caja = await marcado(dueno.token);
});
afterAll(limpiarPines);

const muerta = async (s: Sesion, muestra: string) => {
  expect((await yo(s.token)).estado, muestra).toBe(401);
  expect((await renovar(s.refresh)).estado, muestra).toBe(401);
};
const cambiarRol = async (miembroId: string, rol: string) => {
  const r = await (
    await como('dueno')
  )('PUT', `/api/v1/equipo/${miembroId}/roles`, {
    roles: [{ sedeId: hotelA.sedeId, rol }],
  });
  expect(r.estado, r.texto).toBeLessThan(300);
};

describe('lo que cierra la sesión de PIN', () => {
  it('la baja: ni sigue, ni renueva, ni entra; al volver no revive el PIN', async () => {
    const p = await personaConPin();
    const s = await abrirConPin(caja.cookie, p);
    const duena = await como('dueno');
    expect((await duena('POST', `/api/v1/equipo/${p.miembroId}/desactivar`)).estado).toBeLessThan(
      300,
    );
    await muerta(s, 'baja');
    expect((await conPin(caja.cookie, p.miembroId, p.pin)).json?.codigo).toBe('pin.incorrecto');
    expect((await duena('POST', `/api/v1/equipo/${p.miembroId}/reactivar`)).estado).toBeLessThan(
      300,
    );
    expect((await conPin(caja.cookie, p.miembroId, p.pin)).json?.codigo).toBe('pin.incorrecto');
    await muerta(s, 'reactivada');
  });

  it('PIN nuevo o quitado: la abierta muere, el viejo no entra y el freno queda en cero', async () => {
    const p = await personaConPin();
    const s = await abrirConPin(caja.cookie, p);
    const otro = pinNuevo(p.pin);
    expect((await definirPin(p.sesion.token, otro, p.contrasena)).estado).toBe(204);
    await muerta(s, 'pin nuevo');
    expect((await conPin(caja.cookie, p.miembroId, p.pin)).json?.codigo).toBe('pin.incorrecto');
    const s2 = await abrirConPin(caja.cookie, { ...p, pin: otro });
    expect((await con(p.sesion.token, 'DELETE', MI_PIN)).estado).toBe(204);
    expect((await con(p.sesion.token, 'DELETE', MI_PIN)).estado).toBe(204);
    await muerta(s2, 'pin quitado');
    expect((await conPin(caja.cookie, p.miembroId, otro)).json?.codigo).toBe('pin.incorrecto');
    expect((await yo(p.sesion.token)).estado).toBe(200);
  });

  it('el ascenso a administrador: muere enseguida y no hay PIN, viejo ni nuevo', async () => {
    const p = await personaConPin();
    const s = await abrirConPin(caja.cookie, p);
    await cambiarRol(p.miembroId, 'administrador');
    await muerta(s, 'ascenso');
    expect((await conPin(caja.cookie, p.miembroId, p.pin)).json?.codigo).toBe('pin.incorrecto');
    expect((await personasEn(caja.cookie)).texto).not.toContain(p.miembroId);
    expect((await definirPin(p.sesion.token, p.pin, p.contrasena)).estado).toBe(401);
  });

  /** Decidido en ADR-0012: el PIN es suyo y lo creó con su contraseña; mientras administra no sirve de nada. */
  it('al volver de administrador, su mismo PIN sirve; el de otra persona, nunca', async () => {
    const [p, q] = [await personaConPin(), await personaConPin()];
    await cambiarRol(p.miembroId, 'administrador');
    expect((await conPin(caja.cookie, p.miembroId, p.pin)).json?.codigo).toBe('pin.incorrecto');
    await cambiarRol(p.miembroId, 'recepcion');
    await abrirConPin(caja.cookie, p);
    if (q.pin !== p.pin)
      expect((await conPin(caja.cookie, p.miembroId, q.pin)).json?.codigo).toBe('pin.incorrecto');
  });

  it('entrar otra persona con PIN cierra la anterior del mismo navegador', async () => {
    const [p, q] = [await personaConPin(), await personaConPin()];
    const s = await abrirConPin(caja.cookie, p);
    const conClave = await entrarCon(p);
    await abrirConPin(caja.cookie, q, `__Host-gesthor_sesion=${s.refresh}`);
    await muerta(s, 'relevo');
    await abrirConPin(caja.cookie, q, `__Host-gesthor_sesion=${conClave.refresh}`);
    await muerta(conClave, 'relevo desde contraseña');
  });
});

describe('dos hoteles', () => {
  const entrarA = (correo: string, contrasena: string, empresaId: string) =>
    pedir('POST', '/api/v1/sesion', {
      cuerpo: { identificador: correo, contrasena, empresaId },
      cabeceras: { ...deLaApp(), Cookie: deDispositivo(caja.cookie) },
      desde: ipNueva(),
    });

  it('empresaId de un hotel ajeno: no entra ni cambia el freno', async () => {
    const p = await personaConPin();
    await conPin(caja.cookie, p.miembroId, pinNuevo(p.pin));
    const antes = await contadores(caja.id);
    for (const empresa of [hotelB.empresaId, randomUUID()]) {
      const r = await entrarA(p.correo, p.contrasena, empresa);
      expect([401, 403], r.texto).toContain(r.estado);
      expect(r.refresh).toBeNull();
    }
    expect(await contadores(caja.id)).toEqual(antes);
  });

  it('quien trabaja en los dos: el PIN de uno no abre el otro, ni la sesión cruza', async () => {
    const p = await personaConPin();
    const inv = await invitar(await como('dueno', 'hotelB'), hotelB.sedeId);
    const cuerpo = { tipo: 'existente', token: inv.token, identificador: p.correo };
    const acepta = await publica('aceptar', { ...cuerpo, contrasena: p.contrasena });
    expect(acepta.estado, acepta.texto).toBeLessThan(300);
    const [m] = await consultar<{ id: string }>(
      'SELECT id FROM miembros WHERE empresa_id = $1 AND cuenta_id = $2',
      [hotelB.empresaId, p.cuentaId],
    );
    const enB = await entrarA(p.correo, p.contrasena, hotelB.empresaId);
    expect(enB.estado, enB.texto).toBe(200);
    const pinB = pinNuevo(p.pin);
    expect((await definirPin(enB.json?.tokenAcceso as string, pinB, p.contrasena)).estado).toBe(
      204,
    );
    for (const [id, pin] of [
      [p.miembroId, pinB],
      [m!.id, pinB],
      [m!.id, p.pin],
    ] as const)
      expect((await conPin(caja.cookie, id, pin)).json?.codigo).toBe('pin.incorrecto');
    const s = await abrirConPin(caja.cookie, p);
    expect((await con(s.token, 'GET', '/api/v1/politicas', hotelB.sedeId)).estado).toBe(403);
  });
});
