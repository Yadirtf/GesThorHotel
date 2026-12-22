import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  con,
  cookieInventada,
  cookiePuesta,
  deDispositivo,
  DISPOSITIVOS,
  entrarCon,
  envejecer,
  limpiarDispositivos,
  type Marcado,
  marcado,
  marcar,
  renovar,
  type Sesion,
  sidDe,
  yo,
} from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Dispositivos compartidos (#203): la cookie al entrar, el cierre a los 15 minutos y lo que pasa al quitarlos. */
const { hotelA, hotelB } = inject('entorno');
let duenoA: Sesion;
let duenoB: Sesion;
let caja: Marcado;
let ajeno: Marcado;

usarIpsDesde(175);
beforeAll(async () => {
  await limpiarDispositivos();
  await restaurarHoteles();
  duenoA = await entrarCon(hotelA);
  duenoB = await entrarCon(hotelB);
  caja = await marcado(duenoA.token);
  ajeno = await marcado(duenoB.token, hotelB.sedeId);
});
afterAll(limpiarDispositivos);

const atada = async (token: string) =>
  (
    await consultar<{ dispositivo_id: string | null }>(
      'SELECT dispositivo_id FROM plataforma.sesiones WHERE id = $1',
      [sidDe(token)],
    )
  )[0]?.dispositivo_id;
const quitar = (token: string, id: string, sede = hotelA.sedeId) =>
  con(token, 'POST', `${DISPOSITIVOS}/${id}/revocar`, sede);

describe('la cookie del dispositivo', () => {
  it('sale con __Host-, HttpOnly, Secure, SameSite=Strict, sin Domain y nunca en el cuerpo', async () => {
    const r = await marcar({
      token: duenoA.token,
      cookie: deDispositivo(caja.cookie),
      cuerpo: { nombre: caja.nombre },
    });
    expect(r.estado, r.texto).toBe(201);
    const cookie = cookiePuesta(r) ?? '';
    for (const bandera of [/; HttpOnly/, /; Secure/, /; SameSite=Strict/, /; Path=\/(;|$)/])
      expect(cookie).toMatch(bandera);
    expect(cookie).not.toMatch(/Domain/i);
    const valor = cookie.split(';')[0]?.split('=')[1] ?? '';
    expect(Object.keys(r.json ?? {}).sort()).toEqual(['id', 'venceEn']);
    expect(r.texto).not.toContain(valor);
    expect(r.cabeceras['cache-control']).toBe('no-store');
    caja = { ...caja, id: r.json?.id as string, cookie: valor };
  });

  it('no abre nada: sola no renueva, y puesta como sesión tampoco', async () => {
    for (const Cookie of [
      deDispositivo(caja.cookie),
      `__Host-gesthor_sesion=${caja.cookie}`,
      `__Host-gesthor_sesion=${caja.cookie}; ${deDispositivo(caja.cookie)}`,
    ])
      expect((await renovar('x', { Cookie })).estado, Cookie).toBe(401);
  });

  it('falsificada, rota o parecida: se entra con sesión normal, nunca 500 ni atada a otro', async () => {
    const mala = cookieInventada();
    for (const cookie of [
      deDispositivo(mala),
      deDispositivo(`${caja.cookie.slice(0, 42)}`),
      deDispositivo(`${caja.cookie}'; DROP TABLE sedes`),
      deDispositivo(caja.id),
      deDispositivo('%00'.repeat(15)),
      `gesthor_dispositivo=${caja.cookie}`,
    ]) {
      const s = await entrarCon(hotelA.recepcion, cookie);
      expect(await atada(s.token), cookie).toBeNull();
      expect((await yo(s.token)).json?.dispositivo, cookie).toBeNull();
    }
  });

  it('repetida: vale la primera y no se atan dos dispositivos', async () => {
    const otra = await marcado(duenoA.token);
    const cookie = `${deDispositivo(otra.cookie)}; ${deDispositivo(caja.cookie)}`;
    const s = await entrarCon(hotelA.recepcion, cookie);
    expect(await atada(s.token)).toBe(otra.id);
    expect((await yo(s.token)).json?.dispositivo).toBe(otra.nombre);
  });

  it('con contraseña y código también queda atada', async () => {
    const s = await entrarCon(hotelA.administrador, deDispositivo(caja.cookie));
    expect(await atada(s.token)).toBe(caja.id);
  });

  it('la de otra empresa no muestra a esta el nombre que le puso aquella', async () => {
    const s = await entrarCon(hotelA.recepcion, deDispositivo(ajeno.cookie));
    const perfil = await yo(s.token);
    expect(perfil.estado).toBe(200);
    expect(perfil.texto).not.toContain(ajeno.nombre);
  });

  it('marcar con la cookie de otra empresa no apaga el dispositivo de aquella', async () => {
    const r = await marcar({ token: duenoA.token, cookie: deDispositivo(ajeno.cookie) });
    expect(r.estado, r.texto).toBe(201);
    const lista = await con(duenoB.token, 'GET', DISPOSITIVOS, hotelB.sedeId);
    expect(lista.texto).toContain(ajeno.id);
    expect((await yo(duenoB.token)).estado).toBe(200);
  });
});

describe('cerrar a los 15 minutos sin uso', () => {
  it('renovar en cadena no la alarga: a los 15 minutos muere el token viejo, el nuevo y el refresh', async () => {
    const s = await entrarCon(hotelA.recepcion, deDispositivo(caja.cookie));
    await envejecer(s.token, 14);
    let { token, refresh } = s;
    for (let i = 0; i < 3; i += 1) {
      const r = await renovar(refresh, { Authorization: `Bearer ${token}` });
      expect(r.estado, r.texto).toBe(200);
      token = r.json?.tokenAcceso as string;
      refresh = r.refresh ?? '';
    }
    const [fila] = await consultar<{ hace: number }>(
      'SELECT extract(epoch FROM now() - activa_en)::int AS hace FROM plataforma.sesiones WHERE id = $1',
      [sidDe(token)],
    );
    expect(fila?.hace).toBeGreaterThanOrEqual(14 * 60);
    await envejecer(token, 16);
    for (const t of [s.token, token]) expect((await yo(t)).estado).toBe(401);
    expect((await renovar(refresh)).estado).toBe(401);
    // Ni sin la cookie del dispositivo, ni volviendo a intentar con el token vencido.
    expect((await marcar({ token })).estado).toBe(401);
    expect((await renovar(refresh, { Authorization: `Bearer ${token}` })).estado).toBe(401);
  });

  it('en ráfaga justo después de vencer: ni una petición pasa ni la revive', async () => {
    const s = await entrarCon(hotelA.recepcion, deDispositivo(caja.cookie));
    await envejecer(s.token, 16);
    const rs = await Promise.all(
      Array.from({ length: 12 }, (_, i) => (i % 2 ? yo(s.token) : renovar(s.refresh))),
    );
    expect(rs.map((r) => r.estado)).toEqual(Array.from({ length: 12 }, () => 401));
  });

  it('las rutas públicas con el token no cuentan como uso; una con sesión, sí', async () => {
    const s = await entrarCon(hotelA.recepcion, deDispositivo(caja.cookie));
    await envejecer(s.token, 14.8);
    const desde = ipNueva();
    const cabeceras = { ...deLaApp(), Authorization: `Bearer ${s.token}` };
    await pedir('GET', '/api/v1/salud/vivo', { cabeceras, desde });
    await pedir('POST', '/api/v1/sesion', { cuerpo: {}, cabeceras, desde });
    await envejecer(s.token, 14.9);
    expect((await yo(s.token)).estado).toBe(200);
    const rs = await Promise.all(Array.from({ length: 10 }, () => yo(s.token)));
    expect(rs.every((r) => r.estado === 200)).toBe(true);
  });
});

describe('quitar el dispositivo', () => {
  it('cae la sesión de los demás (token y refresh), sigue la de quien lo quita y no se repite el evento', async () => {
    const d = await marcado(duenoA.token);
    const recepcion = await entrarCon(hotelA.recepcion, deDispositivo(d.cookie));
    const admin = await entrarCon(hotelA.administrador, deDispositivo(d.cookie));
    const fuera = await entrarCon(hotelA.recepcion);
    expect((await yo(recepcion.token)).json?.dispositivo).toBe(d.nombre);
    const rs = await Promise.all([1, 2, 3, 4].map(() => quitar(admin.token, d.id)));
    expect(rs.map((r) => r.estado)).toEqual([204, 204, 204, 204]);
    for (const s of [recepcion, duenoA]) {
      expect((await yo(s.token)).estado).toBe(401);
      expect((await renovar(s.refresh)).estado).toBe(401);
    }
    expect((await yo(admin.token)).json?.dispositivo).toBeNull();
    expect((await yo(fuera.token)).estado).toBe(200);
    const eventos = await consultar(
      `SELECT 1 FROM auditoria WHERE tipo = 'identidad.dispositivo-revocado' AND carga ->> 'dispositivoId' = $1`,
      [d.id],
    );
    expect(eventos).toHaveLength(1);
    const despues = await entrarCon(hotelA.recepcion, deDispositivo(d.cookie));
    expect(await atada(despues.token)).toBeNull();
  });
});
