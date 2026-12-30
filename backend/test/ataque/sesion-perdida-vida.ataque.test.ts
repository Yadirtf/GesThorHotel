import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  deDispositivo,
  entrarCon,
  envejecer,
  limpiarDispositivos,
  type Marcado,
  marcado,
  renovar,
  type Sesion,
  sidDe,
} from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { abrirConPin, personaConPin } from './apoyo-pin';
import { como, restaurarHoteles } from './apoyo-sedes';
import { estadoYo, motivo, pasan, renovada } from './apoyo-sesion-perdida';
import { conCookie, deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Recuperar tras una respuesta perdida (#282, ADR-0040) nunca revive una sesión que ya no debe vivir. */
const { hotelA, hotelB } = inject('entorno');
let caja: Marcado;

usarIpsDesde(62_000);
beforeAll(async () => {
  await limpiarDispositivos();
  await restaurarHoteles();
  caja = await marcado((await entrarCon(hotelA)).token);
});
afterAll(limpiarDispositivos);

const entrar = () => entrarCon(hotelA.recepcion);
const compartida = () => entrarCon(hotelA.recepcion, deDispositivo(caja.cookie));
const cerrar = (refresh: string, extra: Record<string, string> = deLaApp()) =>
  pedir('POST', '/api/v1/sesion/cerrar', {
    cabeceras: { ...extra, ...conCookie(refresh) },
    desde: ipNueva(),
  });
const muerta = async (s: Sesion) => {
  const r = await renovar(s.refresh);
  expect([r.estado, r.refresh], r.texto).toEqual([401, null]);
  expect(await estadoYo(s.token)).toBe(401);
};
/** Se pierde la respuesta, pasa un minuto, ocurre algo y ya no hay forma de volver. */
const noVuelve = async (s: Sesion, algo: (perdida: Sesion) => Promise<unknown>) => {
  const perdida = await renovada(s.refresh);
  await pasan(s.token, 1);
  await algo(perdida);
  for (const muerto of [s, s, perdida]) await muerta(muerto);
};
const enSesion = (s: Sesion, cambio: string) => () =>
  consultar(`UPDATE plataforma.sesiones SET ${cambio} WHERE id = $1`, [sidDe(s.token)]);

describe('la recuperación no revive nada', () => {
  it('cerrada con la cookie vieja o con la nueva', async () => {
    const [a, b] = [await entrar(), await entrar()];
    await noVuelve(a, (perdida) => cerrar(perdida.refresh));
    await noVuelve(b, () => cerrar(b.refresh));
    expect([await motivo(a.token), await motivo(b.token)]).toEqual(['cierre', 'cierre']);
  });

  it('vencida', async () => {
    const s = await entrar();
    await noVuelve(
      s,
      enSesion(s, `creada_en = now() - interval '30 days', vence_en = now() - interval '1 second'`),
    );
  });

  it('sin uso doce horas: tampoco la cookie', async () => {
    const s = await entrar();
    await renovada(s.refresh);
    await pasan(s.token, 1);
    await enSesion(s, `usada_en = now() - interval '12 hours'`)();
    expect((await renovar(s.refresh)).estado).toBe(401);
  });

  it('dispositivo compartido: recuperar no cuenta como uso y a los 16 minutos no vuelve', async () => {
    const s = await compartida();
    await renovada(s.refresh);
    await pasan(s.token, 14);
    const buena = await renovada(s.refresh);
    await pasan(s.token, 2.1);
    for (const r of [buena.refresh, s.refresh]) expect((await renovar(r)).estado).toBe(401);
    expect(await estadoYo(buena.token)).toBe(401);
    const otra = await compartida();
    await noVuelve(otra, () => envejecer(otra.token, 16));
  });

  it('PIN: se recupera como PIN; con la persona de baja o ascendida, no', async () => {
    const p = await personaConPin();
    const s = await abrirConPin(caja.cookie, p);
    await renovada(s.refresh);
    await pasan(s.token, 1);
    const buena = await renovada(s.refresh);
    expect(Buffer.from(buena.token.split('.')[1]!, 'base64url').toString()).toContain('["pin"]');
    const ascendida = await abrirConPin(caja.cookie, p);
    await noVuelve(ascendida, () =>
      consultar(`UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1`, [p.miembroId]),
    );
    const q = await personaConPin();
    const baja = await abrirConPin(caja.cookie, q);
    const duena = await como('dueno');
    await noVuelve(baja, async () => {
      const r = await duena('POST', `/api/v1/equipo/${q.miembroId}/desactivar`);
      expect(r.estado, r.texto).toBeLessThan(300);
    });
    const vuelve = await duena('POST', `/api/v1/equipo/${q.miembroId}/reactivar`);
    expect(vuelve.estado, vuelve.texto).toBeLessThan(300);
    await muerta(baja);
  });

  it('con contraseña: ni de baja ni cuando su cuenta pasa a exigir el segundo factor', async () => {
    const [p, q] = [await personaConPin(), await personaConPin()];
    await noVuelve(p.sesion, () =>
      consultar(`UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1`, [p.miembroId]),
    );
    const duena = await como('dueno');
    await noVuelve(q.sesion, () => duena('POST', `/api/v1/equipo/${q.miembroId}/desactivar`));
  });
});

describe('salir con una cookie vieja', () => {
  it('cierra solo la suya, por vieja que sea; nunca la de otra persona ni otra de la misma', async () => {
    const [s, misma, otra] = [await entrar(), await entrar(), await entrarCon(hotelB.recepcion)];
    let ultima = s;
    for (let n = 0; n < 3; n += 1) ultima = await renovada(ultima.refresh);
    await pasan(s.token, 120);
    for (const mala of ['', 'x', otra.refresh.slice(0, -1), "' OR 1=1 --", sidDe(otra.token)])
      expect((await cerrar(mala)).estado, mala).toBe(204);
    expect((await cerrar(s.refresh, {})).estado).toBe(403);
    expect(await estadoYo(ultima.token)).toBe(200);
    expect((await cerrar(s.refresh)).estado).toBe(204);
    await muerta(ultima);
    // No era la última que tuvo el navegador: queda anotada como cookie reusada, no como una salida.
    expect(await motivo(s.token)).toBe('reuso');
    for (const viva of [misma, otra]) expect(await estadoYo(viva.token)).toBe(200);
  });
});
