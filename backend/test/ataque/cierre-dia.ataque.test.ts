import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  AYER,
  cerrados,
  cerrar,
  CIERRE,
  INTACTA,
  limpiarCierres,
  llegadasDe,
  marca,
  niega,
  noche,
  pedido,
  quedo,
  reservada,
  sinCerrar,
  sinCierres,
  sinFuga,
  ver,
} from './apoyo-cierre';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { personalCon } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { enSede, limpiasEnVenta } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién cierra el día y de cuál sede (#109): ni otro rol, ni con PIN, ni marcando reservas de otra parte. */
const { hotelA, hotelB } = inject('entorno');
let rosa: Empleado;
let enPlaya: Empleado;
let enB: Empleado;
let [mia, dePlaya, deB] = ['', '', ''];

usarIpsDesde(53248);
beforeAll(async () => {
  await limpiarPines();
  await limpiarCierres();
  const una = async (llamar: Llamar, empresaId: string) =>
    reservada(empresaId, (await limpiasEnVenta(llamar, 1)).ids[0]!);
  mia = await una(await como('dueno'), hotelA.empresaId);
  dePlaya = await una(await como('dueno', 'hotelA', hotelA.sedeSinRol), hotelA.empresaId);
  deB = await una(await como('dueno', 'hotelB'), hotelB.empresaId);
  rosa = (await recepcionistas(1))[0]!;
  enPlaya = (await recepcionistas(1, 'hotelA', hotelA.sedeSinRol))[0]!;
  enB = (await recepcionistas(1, 'hotelB'))[0]!;
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarCierres();
});
beforeEach(async () => {
  await sinCierres();
});
const ambas = (llamar: Llamar, cuerpo: unknown = pedido([marca(mia)])) =>
  Promise.all([ver(llamar), cerrar(llamar, cuerpo)]);

describe('quién puede', () => {
  it('sin sesión, con un token inventado o torcido: 401', () =>
    sinCerrar(async () => {
      const [cabeza, , firma] = rosa.token.split('.');
      const otro = Buffer.from(JSON.stringify({ sub: randomUUID(), exp: 9e9 })).toString(
        'base64url',
      );
      for (const Authorization of ['', 'Bearer x', `Bearer ${cabeza}.${otro}.${firma}`])
        for (const r of await ambas((metodo, ruta, cuerpo) =>
          pedir(metodo, ruta, {
            ...{ cuerpo, desde: ipNueva() },
            cabeceras: { Authorization, 'X-Gesthor-Sede': hotelA.sedeId },
          }),
        ))
          sinFuga(r, 401, Authorization.slice(0, 12));
    }));

  it('camarera, ama de llaves, mantenimiento y contador: 403, con un cuerpo bueno o malo', () =>
    sinCerrar(async () => {
      for (const rol of ['camarera', 'ama-de-llaves', 'mantenimiento', 'contador']) {
        const e = await personalCon('contador');
        await consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [e.miembroId, rol]);
        for (const cuerpo of [undefined, { x: 1 }])
          for (const r of await ambas(e.llamar, cuerpo)) {
            sinFuga(r, 403, rol);
            expect(r.texto).not.toMatch(/porCerrar|ultimoCerrado/);
          }
      }
    }));

  it('con PIN pide la contraseña, también a quien sí puede, y no dice nada del día', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const p = await personaConPin();
    const conPin = enSede((await abrirConPin(caja.cookie, p)).token);
    await sinCerrar(async () => {
      for (const cuerpo of [undefined, {}])
        for (const r of await ambas(conPin, cuerpo)) {
          sinFuga(r, 403, 'PIN');
          expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
        }
      for (const [metodo, ruta] of [
        ['HEAD', CIERRE],
        ['GET', `${CIERRE}/`],
        ['GET', `/api/v1/reservas/..%2fcierre-dia`],
        ['PUT', CIERRE],
        ['DELETE', CIERRE],
      ] as const)
        expect([403, 404], `${metodo} ${ruta}`).toContain((await conPin(metodo, ruta)).estado);
    });
    sinFuga(await ver(enSede(p.sesion.token)), 200, 'la misma persona, con contraseña');
  });

  it('quitar el rol vale desde la siguiente petición', async () => {
    const e = (await recepcionistas(1))[0]!;
    sinFuga(await ver(e.llamar), 200, 'con rol');
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [e.miembroId]);
    await sinCerrar(async () => {
      for (const r of await ambas(e.llamar)) sinFuga(r, 403, 'sin rol');
    });
  });
});

describe('de cuál sede', () => {
  it('la sede ajena, inventada, repetida o ausente en la cabecera: 403 o 400, y no cierra ninguna', () =>
    sinCerrar(async () => {
      for (const [quien, sede] of [
        [rosa, hotelA.sedeSinRol],
        [rosa, hotelB.sedeId],
        [enPlaya, hotelA.sedeId],
        [enB, hotelA.sedeId],
        [rosa, randomUUID()],
        [rosa, `${hotelA.sedeId}, ${hotelA.sedeSinRol}`],
        [rosa, "' OR 1=1--"],
      ] as const)
        for (const r of await ambas(enSede(quien.token, sede))) {
          expect([400, 403], r.texto).toContain(r.estado);
          sinFuga(r, r.estado, sede);
        }
    }));

  it('cada quien ve lo suyo y cierra solo su sede', async () => {
    for (const [{ llamar }, propia] of [
      [rosa, mia],
      [enPlaya, dePlaya],
      [enB, deB],
    ] as const)
      expect(llegadasDe(await ver(llamar)).map((l) => l.reservaId)).toEqual([propia]);
    sinFuga(await cerrar(enB.llamar), 200, 'B');
    expect(await cerrados(hotelB.sedeId)).toEqual([AYER]);
    for (const sede of [hotelA.sedeId, hotelA.sedeSinRol, hotelB.sedeSinRol])
      expect(await cerrados(sede)).toEqual([]);
    expect((await ver(rosa.llamar)).json).toMatchObject({
      ...{ ultimoCerrado: null, porCerrar: { desde: AYER, hasta: AYER } },
    });
  });

  it('marcar una de otra sede u otro hotel responde igual que una inventada, abierto o ya cerrado', async () => {
    const pedir = (id: string) => cerrar(rosa.llamar, pedido([marca(id)]));
    await sinCerrar(async () => {
      const inventada = await pedir(randomUUID());
      niega(inventada, 'cierre.cambio');
      for (const id of [dePlaya, deB]) expect((await pedir(id)).json).toEqual(inventada.json);
    });
    sinFuga(await cerrar(enPlaya.llamar, pedido([marca(dePlaya)])), 200, 'Playa');
    sinFuga(await cerrar(rosa.llamar), 200, 'Centro');
    await sinCerrar(async () => {
      const inventada = await pedir(randomUUID());
      niega(inventada, 'cierre.ya_cerrado');
      // La de Playa ya está marcada: tampoco se nota desde el centro.
      for (const id of [dePlaya, deB]) expect((await pedir(id)).json).toEqual(inventada.json);
    });
    for (const id of [mia, deB]) expect(await quedo(id)).toEqual(INTACTA);
    expect(await cerrados(hotelA.sedeId)).not.toContain(noche(0));
  });
});
