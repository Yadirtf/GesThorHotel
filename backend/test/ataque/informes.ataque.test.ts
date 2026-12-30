import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { AYER, cerradoHasta, limpiarCierres, noche, reservada } from './apoyo-cierre';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { contador, INFORME, leido, SEMANA, sinCifras, ver } from './apoyo-informes';
import { enSede, limpiasEnVenta } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién ve las cifras del negocio y de cuál sede (#110, ADR-0043). */
const { hotelA, hotelB } = inject('entorno');
const playa = { empresaId: hotelA.empresaId, sedeId: hotelA.sedeSinRol };
let ana: Empleado;
let enPlaya: Empleado;
let enB: Empleado;

usarIpsDesde(54784);
beforeAll(async () => {
  await limpiarPines();
  await limpiarCierres();
  // Una noche vendida en el centro, dos en la playa y tres en el hotel B.
  for (const [hotel, sede, noches] of [
    ['hotelA', hotelA.sedeId, 1],
    ['hotelA', playa.sedeId, 2],
    ['hotelB', hotelB.sedeId, 3],
  ] as const) {
    const { ids } = await limpiasEnVenta(await como('dueno', hotel, sede), noches);
    for (const id of ids) await reservada(inject('entorno')[hotel].empresaId, id, -1, 0);
  }
  await cerradoHasta(playa, noche(-3));
  ana = await contador();
  enPlaya = await contador('hotelA', playa.sedeId);
  enB = await contador('hotelB');
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarCierres();
});

describe('quién puede', () => {
  it('sin sesión, con un token inventado, torcido o sin firma: 401', async () => {
    const [cabeza, cuerpo, firma] = ana.token.split('.');
    const enBase64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
    const otro = enBase64({ sub: randomUUID(), exp: 9e9 });
    for (const Authorization of [
      ...['', 'Bearer x', `Bearer ${cabeza}.${otro}.${firma}`],
      `Bearer ${enBase64({ alg: 'none', typ: 'JWT' })}.${cuerpo}.`,
    ])
      sinCifras(
        await pedir('GET', SEMANA, {
          desde: ipNueva(),
          cabeceras: { Authorization, 'X-Gesthor-Sede': hotelA.sedeId },
        }),
        ...([401, Authorization.slice(0, 12)] as const),
      );
  });

  it('recepción, ama de llaves, camarera y mantenimiento: 403, con fechas buenas o malas', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'camarera', 'mantenimiento']) {
      const { llamar, miembroId } = await contador();
      await consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol]);
      for (const ruta of [SEMANA, INFORME, `${INFORME}?desde=x`])
        sinCifras(await llamar('GET', ruta), 403, rol);
    }
  });

  it('el dueño, el administrador y el contador sí', async () => {
    for (const llamar of [await como('dueno'), await como('administrador'), ana.llamar])
      expect((await ver(llamar)).cumplido.vendidas).toBe(1);
  });

  it('con PIN pide la contraseña, también al contador y con trucos de ruta o de método', async () => {
    const equipo = await marcado((await entrarCon(hotelA)).token);
    const p = await personaConPin();
    await consultar("UPDATE roles_sede SET rol = 'contador' WHERE miembro_id = $1", [p.miembroId]);
    const conPin = enSede((await abrirConPin(equipo.cookie, p)).token);
    for (const ruta of [SEMANA, INFORME, `${INFORME}?desde=x`]) {
      const r = await conPin('GET', ruta);
      sinCifras(r, 403, 'PIN');
      expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
    }
    for (const [metodo, ruta] of [
      ['HEAD', SEMANA],
      ['GET', SEMANA.replace('?', '/?')],
      ['GET', SEMANA.replace('informes', 'INFORMES')],
      ['GET', SEMANA.replace('/informes', '//informes')],
      ['GET', SEMANA.replace('/informes', '/reservas/..%2finformes')],
      ['POST', SEMANA],
    ] as const) {
      const r = await conPin(metodo, ruta);
      expect([403, 404], `${metodo} ${ruta}`).toContain(r.estado);
      sinCifras(r, r.estado, ruta);
    }
    leido(await enSede(p.sesion.token)('GET', SEMANA), 'la misma persona, con contraseña');
  });

  it('quitar el rol, o cambiarlo, vale desde la siguiente petición', async () => {
    const e = await contador();
    await ver(e.llamar);
    await consultar("UPDATE roles_sede SET rol = 'recepcion' WHERE miembro_id = $1", [e.miembroId]);
    sinCifras(await e.llamar('GET', SEMANA), 403, 'recepción');
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [e.miembroId]);
    sinCifras(await e.llamar('GET', SEMANA), 403, 'sin rol');
  });
});

describe('de cuál sede', () => {
  it('cada quien ve solo la suya, sin rastro del cierre ni de las ventas de las demás', async () => {
    for (const [{ llamar }, vendidas, primerCierre] of [
      [ana, 1, null],
      [enPlaya, 2, noche(-3)],
      [enB, 3, null],
    ] as const) {
      const informe = await ver(llamar);
      expect(informe).toMatchObject({ primerCierre, cumplido: { vendidas } });
      expect(informe.dias.filter((d) => d.vendidas > 0).map((d) => d.fecha)).toEqual([AYER]);
      // Playa cerró hace tres noches con una sola habitación: solo ella lo sabe.
      expect(informe.dias.some((d) => d.estado === 'cerrado')).toBe(primerCierre !== null);
    }
  });

  it('la ajena, la inventada o dos en la cabecera: el mismo 403', async () => {
    const respuestas: unknown[] = [];
    for (const [quien, sede] of [
      [ana, playa.sedeId],
      [ana, hotelB.sedeId],
      [enPlaya, hotelA.sedeId],
      [enB, hotelA.sedeId],
      [ana, randomUUID()],
      [ana, `${hotelA.sedeId}, ${playa.sedeId}`],
      [ana, "' OR 1=1--"],
      [ana, ''],
    ] as const) {
      const r = await conToken(quien.token, sede)('GET', SEMANA);
      sinCifras(r, 403, sede);
      respuestas.push(r.json);
    }
    expect(new Set(respuestas.map((r) => JSON.stringify(r))).size).toBe(1);
  });

  it('sin cabecera vale su única sede; con dos, el dueño debe elegir', async () => {
    const sinSede = (token: string) =>
      pedir('GET', SEMANA, { cabeceras: { Authorization: `Bearer ${token}` }, desde: ipNueva() });
    expect(leido(await sinSede(enPlaya.token)).cumplido.vendidas).toBe(2);
    const r = await sinSede((await entrarCon(hotelB)).token);
    sinCifras(r, 409, 'dueño');
    expect(r.json?.codigo).toBe('sede.elegir');
  });

  it('contador en una y camarera en la otra: solo la primera, con o sin otra sede en la consulta', async () => {
    const e = await contador();
    await consultar(
      `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'camarera')`,
      [playa.empresaId, e.miembroId, playa.sedeId],
    );
    expect((await ver(e.llamar)).cumplido.vendidas).toBe(1);
    sinCifras(await conToken(e.token, playa.sedeId)('GET', SEMANA), 403, 'camarera');
    for (const extra of ['sede', 'sedeId', 'empresaId', 'sede_id'])
      sinCifras(await e.llamar('GET', `${SEMANA}&${extra}=${playa.sedeId}`), 400, extra);
  });
});
