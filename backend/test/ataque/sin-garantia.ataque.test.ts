import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conCompania, vaciarCompanias } from './apoyo-companias';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { desdeHoy, limpiarFolios, niega, pagar, sinAnotar, sinFuga } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Quién llega a la lista de reservas sin anticipo (#94): sin sesión, otra empresa, otra sede, otro rol y con PIN. */
const LISTA = '/api/v1/folios/sin-garantia';
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
let ana: Empleado;
let enPlaya: Empleado;
let deB: Empleado;
let tipoA: string;
let tipoB: string;
let mia: string;
let vecina: string;
let ajena: string;

usarIpsDesde(22528);
beforeAll(async () => {
  await limpiarPines();
  await limpiarFolios();
  await vaciarCompanias();
  ({ tipoId: tipoA } = await enVenta(await como('dueno'), 8));
  const vecino = await enVenta(await como('dueno', 'hotelA', playa), 2);
  ({ tipoId: tipoB } = await enVenta(await como('dueno', 'hotelB'), 6));
  ana = (await recepcionistas(1))[0]!;
  enPlaya = (await recepcionistas(1, 'hotelA', playa))[0]!;
  deB = (await recepcionistas(1, 'hotelB'))[0]!;
  mia = await desdeHoy(ana.llamar, tipoA);
  vecina = await desdeHoy(enPlaya.llamar, vecino.tipoId);
  ajena = await desdeHoy(deB.llamar, tipoB);
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarFolios();
  await vaciarCompanias();
});

const ids = (r: Respuesta): string[] =>
  (r.json?.reservas as { reservaId: string }[]).map(({ reservaId }) => reservaId);
async function lista(llamar: Llamar, ruta = LISTA): Promise<string[]> {
  const r = await llamar('GET', ruta);
  sinFuga(r, 200, ruta);
  return ids(r);
}
function cerrada(r: Respuesta, estado: number, muestra: string): void {
  sinFuga(r, estado, muestra);
  expect(r.json, muestra).not.toHaveProperty('reservas');
  for (const id of [mia, vecina, ajena]) expect(r.texto, muestra).not.toContain(id);
}

describe('sin permiso', () => {
  it('sin token, inventado, alterado, sin firma o solo con la cookie: 401', async () => {
    const [cabeza, carga, firma] = ana.token.split('.') as [string, string, string];
    const sinFirma = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
    for (const token of [
      ...['', 'x.y.z', `${cabeza}.${carga}.`, `${sinFirma}.${carga}.`],
      `${cabeza}.${carga}.${[...firma].reverse().join('')}`,
    ])
      cerrada(await conToken(token, hotelA.sedeId)('GET', LISTA), 401, token.slice(0, 8));
    const cabeceras = {
      ...deLaApp(),
      ...{ Cookie: `__Host-gesthor_sesion=${ana.token}`, 'X-Gesthor-Sede': hotelA.sedeId },
    };
    cerrada(await pedir('GET', LISTA, { cabeceras, desde: ipNueva() }), 401, 'cookie');
    cerrada(await pedir('GET', LISTA, { desde: ipNueva() }), 401, 'nada');
  });

  it('limpieza, mantenimiento, contador o sin rol: 403', async () => {
    const roles = ['ama-de-llaves', 'mantenimiento', 'contador', null];
    for (const [i, { miembroId, llamar }] of (await recepcionistas(4)).entries()) {
      const rol = roles[i];
      await (rol
        ? consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol])
        : consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [miembroId]));
      cerrada(await llamar('GET', LISTA), 403, rol ?? 'sin rol');
    }
  });

  it('con PIN: 403 en su sede y en otra, también con HEAD y con trucos de ruta', async () => {
    const dueno = await entrarCon(hotelA);
    const caja = await marcado(dueno.token);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    const conPin = conToken(token, hotelA.sedeId);
    const r = await conPin('GET', LISTA);
    niega(r, 403, 'cuenta.requiere_contrasena');
    cerrada(r, 403, 'con PIN');
    cerrada(await conToken(token, playa)('GET', LISTA), 403, 'otra sede');
    for (const [metodo, ruta] of [
      ['HEAD', LISTA],
      ['GET', `${LISTA}/`],
      ['GET', `${LISTA}?metodo=clave`],
      ['GET', LISTA.toUpperCase().replace('/API/V1', '/api/v1')],
      ['GET', `/api/v1/politicas/../folios/sin-garantia`],
      ['GET', `/api/v1/folios%2fsin-garantia`],
    ] as const) {
      const x = await conPin(metodo, ruta);
      expect([403, 404], `${metodo} ${ruta}`).toContain(x.estado);
      expect(x.texto, ruta).not.toContain(mia);
    }
    expect(await lista(conToken(luis.sesion.token, hotelA.sedeId))).toContain(mia);
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
  });

  it('otro método no existe y no anota nada', () =>
    sinAnotar(async () => {
      for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE'])
        cerrada(await ana.llamar(metodo, LISTA, { reservaId: mia }), 404, metodo);
    }));
});

describe('solo lo de la sede activa', () => {
  it('cada quien ve lo suyo, aunque pida otra empresa o sede en la consulta', async () => {
    const trucos = new URLSearchParams({
      ...{ empresaId: hotelB.empresaId, sedeId: hotelB.sedeId, limite: '99999' },
      ...{ hoy: '2000-01-01', reservaId: ajena },
    });
    for (const ruta of [
      LISTA,
      `${LISTA}?${trucos.toString()}`,
      `${LISTA}?__proto__[x]=1&a[]='--`,
    ]) {
      expect(await lista(ana.llamar, ruta)).toEqual([mia]);
      expect(await lista(enPlaya.llamar, ruta)).toEqual([vecina]);
      expect(await lista(deB.llamar, ruta)).toEqual([ajena]);
    }
    const dueno = await como('dueno', 'hotelA', playa);
    expect(await lista(dueno)).toEqual([vecina]);
  });

  it('la sede de otro, repetida o rara en la cabecera: 403', async () => {
    for (const sede of [
      playa,
      hotelB.sedeId,
      randomUUID(),
      `${hotelA.sedeId},${playa}`,
      `x' OR 1=1`,
    ])
      cerrada(await conToken(ana.token, sede)('GET', LISTA), 403, sede);
    cerrada(await conToken(deB.token, hotelA.sedeId)('GET', LISTA), 403, 'B en A');
  });

  it('pagar la gemela de otra empresa, con el mismo id, no quita la mía', async () => {
    const id = await desdeHoy(ana.llamar, tipoA);
    expect(await desdeHoy(deB.llamar, tipoB, { reservaId: id })).toBe(id);
    sinFuga(await pagar(deB.llamar, id), 200, 'pagar en B');
    expect(await lista(deB.llamar)).not.toContain(id);
    expect(await lista(ana.llamar)).toContain(id);
  });

  it('el crédito que da otra empresa a la misma compañía no cubre la mía', async () => {
    const companiaId = randomUUID();
    await conCompania(await como('dueno', 'hotelB'), {
      ...{ companiaId, credito: { plazoDias: 30, cupo: null } },
    });
    await conCompania(await como('dueno'), { companiaId, credito: null });
    const id = await desdeHoy(ana.llamar, tipoA, { companiaId });
    const suya = await desdeHoy(deB.llamar, tipoB, { companiaId });
    expect(await lista(ana.llamar)).toContain(id);
    expect(await lista(deB.llamar)).not.toContain(suya);
  });
});
