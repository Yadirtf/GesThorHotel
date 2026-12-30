import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conCaja } from './apoyo-caja';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import {
  cajaCerrada,
  detalle,
  idsDe,
  lista,
  LISTA,
  niega,
  RESUMEN,
  resumen,
  RUTAS,
  SEMANA,
  sinFuga,
  unaCaja,
} from './apoyo-informe-caja';
import { contador } from './apoyo-informes';
import { enSede } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién ve lo que recibió cada persona y de cuál sede (#110, ADR-0043 puntos 8 y 11). */
const { hotelA, hotelB } = inject('entorno');
const [centro, playa] = [hotelA.sedeId, hotelA.sedeSinRol];
let ana: Empleado;
let enPlaya: Empleado;
let enB: Empleado;
let suyas: { centro: string; playa: string; b: string };

usarIpsDesde(55808);
beforeAll(async () => {
  await limpiarPines();
  await limpiarTraslados();
  suyas = {
    centro: await cajaCerrada(await como('dueno')),
    playa: await cajaCerrada(await como('dueno', 'hotelA', playa)),
    b: await cajaCerrada(await como('dueno', 'hotelB')),
  };
  ana = await contador();
  enPlaya = await contador('hotelA', playa);
  enB = await contador('hotelB');
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarTraslados();
});

describe('quién puede', () => {
  it('sin sesión, con un token inventado, torcido o sin firma: 401 en las tres', async () => {
    const [cabeza, cuerpo, firma] = ana.token.split('.');
    const enBase64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
    const otro = enBase64({ sub: randomUUID(), exp: 9e9 });
    for (const ruta of [...RUTAS, unaCaja(suyas.centro)])
      for (const Authorization of [
        ...['', 'Bearer x', `Bearer ${cabeza}.${otro}.${firma}`],
        `Bearer ${enBase64({ alg: 'none', typ: 'JWT' })}.${cuerpo}.`,
      ]) {
        const cabeceras = { Authorization, 'X-Gesthor-Sede': centro };
        niega(await pedir('GET', ruta, { desde: ipNueva(), cabeceras }), 401, ruta);
      }
  });

  it('recepción, ama de llaves, camarera y mantenimiento: el mismo 403, exista o no la caja', async () => {
    const vistos = new Set<string>();
    for (const rol of ['recepcion', 'ama-de-llaves', 'camarera', 'mantenimiento']) {
      const { llamar, miembroId } = await contador();
      await consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol]);
      for (const ruta of [...RUTAS, unaCaja(suyas.centro), RESUMEN, `${LISTA}?cursor=x`]) {
        const r = await llamar('GET', ruta);
        niega(r, 403, `${rol} ${ruta}`);
        vistos.add(JSON.stringify(r.json));
      }
    }
    expect(vistos.size).toBe(1);
  });

  it('el dueño, el administrador y el contador sí, y quitarle el rol vale desde la siguiente', async () => {
    for (const llamar of [await como('dueno'), await como('administrador'), ana.llamar]) {
      expect((await resumen(llamar)).personas).toHaveLength(1);
      expect(idsDe(await lista(llamar))).toEqual([suyas.centro]);
      expect((await detalle(llamar, suyas.centro)).turno.id).toBe(suyas.centro);
    }
    const e = await contador();
    await resumen(e.llamar);
    await consultar("UPDATE roles_sede SET rol = 'recepcion' WHERE miembro_id = $1", [e.miembroId]);
    for (const ruta of RUTAS) niega(await e.llamar('GET', ruta), 403, 'recepción');
  });

  it('con PIN pide la contraseña en las tres, también con trucos de ruta o de método', async () => {
    const equipo = await marcado((await entrarCon(hotelA)).token);
    const p = await personaConPin();
    await consultar("UPDATE roles_sede SET rol = 'contador' WHERE miembro_id = $1", [p.miembroId]);
    const conPin = enSede((await abrirConPin(equipo.cookie, p)).token);
    for (const ruta of [...RUTAS, unaCaja(suyas.centro), RESUMEN]) {
      const r = await conPin('GET', ruta);
      niega(r, 403, `PIN ${ruta}`);
      expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
    }
    for (const [metodo, ruta] of [
      ...[['HEAD', RUTAS[0]!] as const, ['HEAD', unaCaja(suyas.centro)] as const],
      ['GET', `${RESUMEN}/${SEMANA}`],
      ['GET', RUTAS[0]!.replace('caja', 'CAJA')],
      ['GET', RUTAS[1]!.replace('/informes', '/caja/..%2finformes')],
      ['GET', `${unaCaja(suyas.centro)}/`],
      ['POST', RUTAS[1]!],
    ] as const) {
      const r = await conPin(metodo, ruta);
      expect([403, 404], `${metodo} ${ruta}`).toContain(r.estado);
      niega(r, r.estado, ruta);
    }
    await detalle(enSede(p.sesion.token), suyas.centro);
  });
});

describe('de cuál sede', () => {
  it('cada quien ve solo la suya; la caja ajena, abierta, inventada o torcida: el mismo 404', async () => {
    const abierta = await conCaja(await como('administrador'));
    const respuestas = new Set<string>();
    for (const [{ llamar }, propia, ajenas] of [
      [ana, suyas.centro, [suyas.playa, suyas.b, abierta]],
      [enPlaya, suyas.playa, [suyas.centro, suyas.b, abierta]],
      [enB, suyas.b, [suyas.centro, suyas.playa, abierta]],
    ] as const) {
      expect(idsDe(await lista(llamar))).toEqual([propia]);
      expect((await resumen(llamar)).personas).toMatchObject([{ turnos: 1 }]);
      await detalle(llamar, propia.toUpperCase());
      const malas = [randomUUID(), 'x', `${propia}'--`, `{${propia}}`, '%00', 'null', '1'];
      for (const id of [...ajenas, ...malas]) {
        const r = await llamar('GET', unaCaja(id));
        niega(r, 404, id);
        respuestas.add(JSON.stringify(r.json));
      }
    }
    expect([...respuestas].map((r) => (JSON.parse(r) as { codigo: string }).codigo)).toEqual([
      'caja.no_encontrada',
    ]);
  });

  it('el dueño, que puede en las dos, ve solo la de la cabecera: ni un peso de la otra', async () => {
    for (const [sede, propia, otra] of [
      [centro, suyas.centro, suyas.playa],
      [playa, suyas.playa, suyas.centro],
    ] as const) {
      const llamar = await como('dueno', 'hotelA', sede);
      expect((await resumen(llamar)).personas).toMatchObject([{ turnos: 1 }]);
      expect(idsDe(await lista(llamar))).toEqual([propia]);
      niega(await llamar('GET', unaCaja(otra)), 404, 'su otra sede');
    }
  });

  it('una sede ajena, inventada o doble en la cabecera: el mismo 403 en las tres', async () => {
    const respuestas = new Set<string>();
    for (const [quien, sede] of [
      ...[[ana, playa] as const, [ana, hotelB.sedeId] as const, [enPlaya, centro] as const],
      ...[[enB, centro] as const, [ana, randomUUID()] as const, [ana, "' OR 1=1--"] as const],
      [ana, `${centro}, ${playa}`],
    ] as const)
      for (const ruta of [...RUTAS, unaCaja(suyas.playa)]) {
        const r = await conToken(quien.token, sede)('GET', ruta);
        niega(r, 403, `${sede} ${ruta}`);
        respuestas.add(JSON.stringify(r.json));
      }
    expect(respuestas.size).toBe(1);
  });

  it('contador en una y camarera en la otra: solo la primera, aunque la pida en la consulta', async () => {
    const e = await contador();
    await consultar(
      `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'camarera')`,
      [hotelA.empresaId, e.miembroId, playa],
    );
    expect(idsDe(await lista(e.llamar))).toEqual([suyas.centro]);
    niega(await e.llamar('GET', unaCaja(suyas.playa)), 404, 'la de la playa');
    const alla = conToken(e.token, playa);
    for (const ruta of [...RUTAS, unaCaja(suyas.playa)])
      niega(await alla('GET', ruta), 403, 'camarera');
    for (const extra of ['sede', 'sedeId', 'empresaId', 'cuentaId'])
      for (const ruta of [RUTAS[0]!, RUTAS[1]!])
        niega(await e.llamar('GET', `${ruta}&${extra}=${playa}`), 400, extra);
    const r = await e.llamar('GET', `${unaCaja(suyas.centro)}?sedeId=${playa}`);
    sinFuga(r, r.estado, 'consulta de más');
    expect(r.texto).not.toContain(suyas.playa);
  });
});
