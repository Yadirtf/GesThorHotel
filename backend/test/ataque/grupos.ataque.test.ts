import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { personalCon } from './apoyo-estados';
import {
  agregar,
  GRUPOS,
  habitaciones,
  integros,
  niega,
  pedidoGrupo,
  reservasDe,
  reservasEn,
  sinFuga,
  sinVender,
  vendido,
  venta,
  ver,
} from './apoyo-grupos';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede vender y ver grupos (#93): otra sede, otra empresa, otro rol, ids ajenos. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let centro: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let rosa: Llamar;
let luis: Llamar;
let enPlaya: Llamar;
let enB: Llamar;
let tokenRosa: string;

usarIpsDesde(8960);
beforeAll(async () => {
  await restaurarHoteles();
  centro = await enVenta(await como('dueno'), 12);
  playa = await enVenta(await como('dueno', 'hotelA', playaId), 6);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 6);
  const personal = await recepcionistas(2);
  [rosa, luis] = personal.map((e) => e.llamar) as [Llamar, Llamar];
  tokenRosa = personal[0]!.token;
  enPlaya = (await recepcionistas(1, 'hotelA', playaId))[0]!.llamar;
  enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** Las cuatro rutas. */
const rutas = (grupoId: string) =>
  [
    ['POST', GRUPOS, pedidoGrupo(habitaciones(centro.tipoId, 2))],
    ['POST', reservasDe(grupoId), venta(habitaciones(centro.tipoId, 1))],
    ['GET', GRUPOS, undefined],
    ['GET', `${GRUPOS}/${grupoId}`, undefined],
  ] as const;

describe('sin permiso', () => {
  it('sin token, con uno roto o sin firma: 401; sede ajena o ninguna: 403', async () => {
    const { p } = await vendido(rosa, centro.tipoId);
    const [cabeza, cuerpo] = tokenRosa.split('.');
    const sinFirma = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${cuerpo}.`;
    await sinVender(async () => {
      for (const [metodo, ruta, pedido] of rutas(p.grupoId)) {
        for (const token of [undefined, 'x', `${cabeza}.${cuerpo}.AAAA`, sinFirma]) {
          const cabeceras = {
            'X-Gesthor-Sede': hotelA.sedeId,
            ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
          };
          const r = await pedir(metodo, ruta, { cuerpo: pedido, cabeceras, desde: ipNueva() });
          sinFuga(r, 401, `${metodo} ${ruta} ${token}`);
        }
        for (const sede of [playaId, hotelB.sedeId, randomUUID(), `${hotelA.sedeId},${playaId}`])
          sinFuga(await conToken(tokenRosa, sede)(metodo, ruta, pedido), 403, `${ruta} ${sede}`);
      }
    });
  });

  it('ama de llaves, mantenimiento y contador: 403 en las cuatro; administrador sí', async () => {
    const { p } = await vendido(rosa, centro.tipoId);
    await sinVender(async () => {
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const [metodo, ruta, pedido] of rutas(p.grupoId))
          sinFuga(await llamar(metodo, ruta, pedido), 403, `${rol} ${metodo} ${ruta}`);
      }
    });
    sinFuga(await ver(await como('administrador'), p.grupoId), 200, 'administrador');
  });

  it('no hay forma de cambiarlo ni borrarlo por HTTP', async () => {
    const { p } = await vendido(rosa, centro.tipoId);
    await sinVender(async () => {
      for (const metodo of ['PUT', 'PATCH', 'DELETE'])
        for (const ruta of [`${GRUPOS}/${p.grupoId}`, reservasDe(p.grupoId), GRUPOS])
          sinFuga(await rosa(metodo, ruta, { responsableId: null }), 404, `${metodo} ${ruta}`);
    });
  });
});

describe('el grupo de otro', () => {
  it('verlo, listarlo o agregarle: igual que uno inventado', async () => {
    const { p: vecino } = await vendido(enPlaya, playa.tipoId);
    const { p: extraño } = await vendido(enB, ajeno.tipoId);
    await sinVender(async () => {
      const inventado = await ver(luis, randomUUID());
      niega(inventado, 404, 'grupo.no_encontrado');
      for (const { grupoId } of [vecino, extraño]) {
        const leido = await ver(luis, grupoId);
        expect([leido.estado, cuerpoDe(leido)]).toEqual([404, cuerpoDe(inventado)]);
        const r = await agregar(luis, grupoId, venta(habitaciones(centro.tipoId, 1)));
        expect([r.estado, cuerpoDe(r)]).toEqual([404, cuerpoDe(inventado)]);
      }
      for (const raro of ['x', '%00', "'%20OR%201=1--", `${vecino.grupoId}%20`, '..%2freservas'])
        expect([400, 404], raro).toContain((await ver(luis, raro)).estado);
    });
    const lista = await luis('GET', GRUPOS);
    sinFuga(lista, 200, 'lista');
    for (const { grupoId } of [vecino, extraño]) expect(lista.texto).not.toContain(grupoId);
  });

  it('el mismo grupoId en otra sede u otra empresa abre uno propio y no toca el primero', async () => {
    const { p, r } = await vendido(enB, ajeno.tipoId, 2, { entrada: dia(20), salida: dia(22) });
    const mio = await vendido(luis, centro.tipoId, 2, { grupoId: p.grupoId });
    const suyo = await vendido(enPlaya, playa.tipoId, 2, { grupoId: p.grupoId });
    expect((await ver(enB, p.grupoId)).json).toEqual(r.json);
    for (const [llamar, g] of [
      [luis, mio],
      [enPlaya, suyo],
    ] as const)
      expect(reservasEn(await ver(llamar, p.grupoId)).map((x) => x.reservaId)).toEqual(g.ids);
  });
});

it('todo lo vendido quedó completo', integros);
