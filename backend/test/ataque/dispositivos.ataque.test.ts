import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  con,
  cookiePuesta,
  deDispositivo,
  DISPOSITIVOS,
  entrarCon,
  fotoDispositivos,
  FUGA_DISPOSITIVOS,
  limpiarDispositivos,
  type Marcado,
  marcado,
  marcar,
  type Sesion,
} from './apoyo-dispositivos';
import { consultar, limpio } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Dispositivos compartidos (#203): quién puede marcar, ver y quitar, y desde dónde. */
const { hotelA, hotelB } = inject('entorno');
const revocar = (id: string) => `${DISPOSITIVOS}/${id}/revocar`;
let duenoA: Sesion;
let duenoB: Sesion;
let adminA: Sesion;
let recepcionA: Sesion;
let centro: Marcado;
let playa: Marcado;
let ajeno: Marcado;

usarIpsDesde(160);
beforeAll(async () => {
  await limpiarDispositivos();
  await restaurarHoteles();
  duenoA = await entrarCon(hotelA);
  duenoB = await entrarCon(hotelB);
  adminA = await entrarCon(hotelA.administrador);
  recepcionA = await entrarCon(hotelA.recepcion);
  centro = await marcado(duenoA.token);
  playa = await marcado(duenoA.token, hotelA.sedeSinRol);
  ajeno = await marcado(duenoB.token, hotelB.sedeId);
});
afterAll(limpiarDispositivos);

const ids = (r: Respuesta) =>
  ((r.json?.dispositivos ?? []) as { id: string }[]).map((d) => d.id).sort();
function negado(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_DISPOSITIVOS);
  for (const d of [centro, playa, ajeno]) expect(r.texto, muestra).not.toContain(d.nombre);
  expect(cookiePuesta(r), muestra).toBeUndefined();
}
async function intacta(trabajo: () => Promise<void>): Promise<void> {
  const antes = await fotoDispositivos();
  await trabajo();
  expect(await fotoDispositivos()).toEqual(antes);
}

describe('dispositivos: autorización', () => {
  it('sin token o con uno falsificado: 401 en las tres rutas', () =>
    intacta(async () => {
      const [cabecera, , firma] = duenoA.token.split('.');
      const reclamos = { sub: randomUUID(), emp: hotelA.empresaId, sid: randomUUID(), amr: 'otp' };
      const cuerpo = Buffer.from(JSON.stringify(reclamos)).toString('base64url');
      const falso = `${cabecera}.${cuerpo}.${firma}`;
      for (const extra of [
        {},
        { Authorization: `Bearer ${falso}` },
        { Cookie: deDispositivo(centro.cookie) },
      ] as Record<string, string>[])
        for (const [metodo, ruta] of [
          ['GET', DISPOSITIVOS],
          ['POST', DISPOSITIVOS],
          ['POST', revocar(centro.id)],
        ] as const) {
          const cabeceras = { ...deLaApp(), 'X-Gesthor-Sede': hotelA.sedeId, ...extra };
          const cuerpoPost = metodo === 'POST' ? { cuerpo: { nombre: 'Intruso' } } : {};
          const r = await pedir(metodo, ruta, { ...cuerpoPost, cabeceras, desde: ipNueva() });
          negado(r, 401, `${metodo} ${ruta}`);
        }
    }));

  it('recepción no marca, no ve y no quita, ni desde un dispositivo ya marcado', () =>
    intacta(async () => {
      const cookie = deDispositivo(centro.cookie);
      negado(await marcar({ token: recepcionA.token, cookie }), 403, 'marcar');
      negado(await con(recepcionA.token, 'GET', DISPOSITIVOS, undefined, cookie), 403, 'ver');
      negado(await con(recepcionA.token, 'POST', revocar(centro.id)), 403, 'quitar');
    }));

  it('una sede ajena o sin rol en la cabecera: 403, también con la administradora', () =>
    intacta(async () => {
      const casos = [
        [adminA.token, hotelA.sedeSinRol],
        [adminA.token, hotelB.sedeId],
        [duenoA.token, hotelB.sedeId],
        [duenoB.token, hotelA.sedeId],
        [duenoA.token, randomUUID()],
      ] as const;
      for (const [token, sede] of casos) {
        negado(await marcar({ token, sede }), 403, `marcar ${sede}`);
        negado(await con(token, 'GET', DISPOSITIVOS, sede), 403, `ver ${sede}`);
        negado(await con(token, 'POST', revocar(centro.id), sede), 403, `quitar ${sede}`);
      }
    }));

  it('la lista es solo de la sede activa y no trae el secreto ni su huella', async () => {
    const deA = await con(
      adminA.token,
      'GET',
      DISPOSITIVOS,
      hotelA.sedeId,
      deDispositivo(ajeno.cookie),
    );
    expect(ids(deA)).toEqual([centro.id]);
    expect((deA.json?.dispositivos as object[]).map((d) => Object.keys(d).sort())).toEqual([
      ['creadoEn', 'esEste', 'id', 'nombre', 'venceEn'],
    ]);
    expect(deA.json?.dispositivos).toMatchObject([{ esEste: false }]);
    expect(deA.cabeceras['cache-control']).toBe('no-store');
    expect(deA.texto).not.toContain(centro.cookie);
    expect(ids(await con(duenoA.token, 'GET', DISPOSITIVOS, hotelA.sedeSinRol))).toEqual([
      playa.id,
    ]);
    expect(ids(await con(duenoB.token, 'GET', DISPOSITIVOS, hotelB.sedeId))).toEqual([ajeno.id]);
  });

  it('quitar por id uno de otra sede, de otra empresa, inventado o roto: el mismo 404', () =>
    intacta(async () => {
      const textos = new Set<string>();
      const malos = [
        playa.id,
        ajeno.id,
        randomUUID(),
        'x',
        '1;DROP TABLE sedes',
        '%00',
        '__proto__',
      ];
      for (const id of malos) {
        const r = await con(adminA.token, 'POST', revocar(encodeURIComponent(id)));
        negado(r, 404, id);
        textos.add(`${String(r.json?.codigo)}|${String(r.json?.mensaje)}`);
      }
      expect([...textos]).toHaveLength(1);
      negado(await con(duenoB.token, 'POST', revocar(centro.id), hotelB.sedeId), 404, 'B a A');
    }));

  it('sin el rol de administradora, el token que ya tenía deja de servir al instante', () =>
    intacta(async () => {
      const poner = (rol: string) =>
        consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [
          hotelA.administrador.miembroId,
          rol,
        ]);
      await poner('recepcion');
      try {
        negado(await marcar({ token: adminA.token }), 403, 'marcar');
        negado(await con(adminA.token, 'POST', revocar(centro.id)), 403, 'quitar');
      } finally {
        await poner('administrador');
      }
    }));
});
