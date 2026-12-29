import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { personalCon } from './apoyo-estados';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { enSede } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import {
  anotado,
  FUGA_SALIDAS,
  niega,
  quienesSalen,
  type QuienesSalen,
  rutaSalida,
  salio,
  salir,
  sinFuga,
  sinSalir,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** El check-out (#102): quién puede, de qué sede, con qué ids y con qué cuerpos. */
const { hotelA, hotelB } = inject('entorno');
const NO_ESTA = 'folio.reserva_no_encontrada';
const marca = registroDesde().length;
let [rosa, eva, leo, enPlaya, enB]: Empleado[] = [];
let h: QuienesSalen;
let id: string;

usarIpsDesde(43008);
beforeAll(async () => {
  await limpiarTraslados();
  h = await quienesSalen(await como('dueno'), 8);
  [rosa, eva, leo] = await recepcionistas(3);
  [enPlaya] = await recepcionistas(1, 'hotelA', hotelA.sedeSinRol);
  [enB] = await recepcionistas(1, 'hotelB');
  ({ id } = await h.pagada(rosa!.llamar));
});
afterAll(async () => {
  await consultar("UPDATE sedes SET estado = 'activa' WHERE empresa_id = $1", [hotelA.empresaId]);
  await despedir();
  await limpiarTraslados();
});
const ambas = (llamar: Llamar, reservaId = id, salidaId: string = randomUUID()) =>
  Promise.all([salir(llamar, reservaId, salidaId), volver(llamar, reservaId, salidaId)]);

describe('quién puede', () => {
  it('sin sesión o con un token torcido, 401; quien no recibe huéspedes, 403 exista o no', () =>
    sinSalir(async () => {
      const [cabeza, , firma] = rosa!.token.split('.');
      const otro = Buffer.from(JSON.stringify({ sub: rosa!.cuentaId, exp: 9e9 }));
      for (const Authorization of [
        ...['', 'Bearer x', `Bearer ${cabeza}.${otro.toString('base64url')}.${firma}`],
      ]) {
        const llamar: Llamar = (metodo, ruta, cuerpo) =>
          pedir(metodo, ruta, {
            ...{ cuerpo, desde: ipNueva() },
            cabeceras: { Authorization, 'X-Gesthor-Sede': hotelA.sedeId },
          });
        for (const r of await ambas(llamar)) sinFuga(r, 401, Authorization.slice(0, 12));
      }
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const reservaId of [id, randomUUID()])
          for (const r of await ambas(llamar, reservaId)) sinFuga(r, 403, rol);
      }
    }));

  it('otra sede u otro hotel: igual que una inventada, y la sede ajena 403', () =>
    sinSalir(async () => {
      const [jefa] = await administradoras(1);
      const casos = [enPlaya!.llamar, enB!.llamar, enSede(jefa!.token, hotelA.sedeSinRol)];
      for (const llamar of casos)
        for (const r of await ambas(llamar)) expect([403, 404], r.texto).toContain(r.estado);
      const inventada = await ambas(enB!.llamar, randomUUID());
      const deA = await ambas(enB!.llamar);
      deA.forEach((r, i) => {
        niega(r, 404, NO_ESTA);
        expect(r.texto).toBe(inventada[i]!.texto);
      });
      for (const [quien, sede] of [
        [enB!, hotelA.sedeId],
        [enPlaya!, hotelA.sedeId],
        [rosa!, hotelA.sedeSinRol],
        [rosa!, hotelB.sedeId],
      ] as const)
        for (const r of await ambas(enSede(quien.token, sede))) sinFuga(r, 403, 'sede');
    }));
});

describe('ids', () => {
  it('mayúsculas en la ruta y en el cuerpo son la misma; repetirla no cierra dos veces', async () => {
    const una = await h.pagada(rosa!.llamar);
    const salidaId = randomUUID();
    const primera = await salir(rosa!.llamar, una.id, salidaId.toUpperCase());
    sinFuga(primera, 200, 'primera');
    for (const [r, s] of [
      [una.id.toUpperCase(), salidaId],
      [una.id, salidaId.toUpperCase()],
    ])
      expect((await salir(rosa!.llamar, r!, s)).json).toEqual(primera.json);
    niega(await salir(eva!.llamar, una.id), 409, 'salida.ya_registrada');
    const ids = [una.id.toUpperCase(), salidaId.toUpperCase()] as const;
    sinFuga(await volver(rosa!.llamar, ...ids), 200, 'deshacer');
    sinFuga(await volver(eva!.llamar, ...ids), 200, 'otra vez');
    niega(await salir(rosa!.llamar, una.id, salidaId), 409, 'salida.deshecha');
    expect(await anotado(una.id)).toMatchObject({
      ...{ vigente: null, salidas: 1, eventos: ['estadia-cerrada', 'salida-deshecha'] },
    });
  });

  it('la de otra reserva o de otra sede no sirve ni para salir ni para deshacer; la de otro hotel no estorba', async () => {
    const una = await h.pagada(rosa!.llamar);
    const suya = await salio(rosa!.llamar, una.id);
    const alla = await quienesSalen(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1);
    const dePlaya = await alla.pagada(enPlaya!.llamar);
    const deAlla = await salio(enPlaya!.llamar, dePlaya.id);
    await sinSalir(async () => {
      for (const s of [suya, deAlla]) {
        niega(await salir(eva!.llamar, id, s), 409, 'salida.id_en_uso');
        niega(await volver(eva!.llamar, id, s), 409, 'salida.no_registrada');
      }
      niega(await volver(eva!.llamar, una.id, deAlla), 409, 'salida.no_registrada');
      niega(await volver(eva!.llamar, una.id, randomUUID()), 409, 'salida.no_registrada');
    });
    const otro = await quienesSalen(await como('dueno', 'hotelB'), 1);
    const deB = await otro.pagada(enB!.llamar);
    sinFuga(await salir(enB!.llamar, deB.id, suya), 200, 'mismo id en B');
    sinFuga(await volver(enB!.llamar, deB.id, suya), 200, 'deshacer en B');
    expect((await anotado(una.id)).vigente).toBe(suya);
  });
});

it('cuerpos torcidos, de más o con una inyección: 400 y nada cambia', () =>
  sinSalir(async () => {
    const salidaId = randomUUID();
    const malos: unknown[] = [
      ...[null, [], {}, { salidaId: null }, { salidaId: 1 }, { salidaId: [salidaId] }],
      ...[{ salidaId: `${salidaId}'; --` }, { salidaId: `${salidaId} ` }],
      ...['forzar', 'empresaId', 'sedeId', 'registradaEn', 'reservaId', 'saldoVisto'].map((k) => ({
        ...{ salidaId, [k]: salidaId },
      })),
      JSON.parse(`{"salidaId":"${salidaId}","__proto__":{"motivo":"x"}}`),
    ];
    for (const c of malos)
      sinFuga(await rosa!.llamar('PUT', rutaSalida(id), c), 400, JSON.stringify(c));
    for (const motivo of [undefined, null, '', 'porque sí', 'no-se-quedo', ['sigue-alojado'], {}])
      sinFuga(
        await leo!.llamar('POST', `${rutaSalida(id)}/deshacer`, { salidaId, motivo }),
        400,
        JSON.stringify(motivo),
      );
    for (const ruta of ['x', `${id}'--`, '%00', '..%2f..'])
      expect([400, 404], ruta).toContain((await salir(enB!.llamar, ruta)).estado);
  }));

it('con la sede desactivada no se cierra ni se deshace nada', async () => {
  const una = await h.pagada(eva!.llamar);
  const suya = await salio(eva!.llamar, una.id);
  // Sin pasar por las reglas: con una caja abierta no se deja desactivar.
  await consultar(
    `WITH sin AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS rol)
     UPDATE sedes SET estado = 'inactiva' WHERE id = $1 AND (SELECT rol FROM sin) = 'replica'`,
    [hotelA.sedeId],
  );
  const rs = [await salir(eva!.llamar, id), await volver(eva!.llamar, una.id, suya)];
  await consultar("UPDATE sedes SET estado = 'activa' WHERE id = $1", [hotelA.sedeId]);
  expect(
    rs.map((r) => r.estado),
    rs.map((r) => r.texto).join(),
  ).toEqual([403, 403]);
});

it('ni un 500 ni nombres de la base en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(/"level":(50|60)/);
  expect(registro).not.toMatch(FUGA_SALIDAS);
});
