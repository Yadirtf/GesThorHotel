import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  apartadasEn,
  apartado,
  apartar,
  BLOQUEOS,
  guardado,
  integros,
  liberar,
  masPara,
  niega,
  pedidoBloqueo,
  plazo,
  rutaLiberar,
  rutaPlazo,
  sinFuga,
  sinTocar,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { personalCon } from './apoyo-estados';
import { ver } from './apoyo-grupos';
import type { Llamar } from './apoyo-invitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { conToken, despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede apartar, prorrogar y liberar (#93): otra sede, otra empresa, otro rol, ids ajenos. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let centro: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let rosa: Llamar;
let tokenRosa: string;
let enPlaya: Llamar;
let enB: Llamar;

usarIpsDesde(11776);
beforeAll(async () => {
  await limpiar();
  centro = await enVenta(await como('dueno'), 12);
  playa = await enVenta(await como('dueno', 'hotelA', playaId), 6);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 6);
  const [suya] = await recepcionistas(1);
  ({ llamar: rosa, token: tokenRosa } = suya!);
  enPlaya = (await recepcionistas(1, 'hotelA', playaId))[0]!.llamar;
  enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
});
afterAll(async () => {
  await quitarOperadores();
  await despedir();
  await limpiar();
});

/** Las tres rutas, con un cuerpo que serviría. */
const rutas = (bloqueoId: string) =>
  [
    ['POST', BLOQUEOS, pedidoBloqueo(centro.tipoId)],
    ['PUT', rutaPlazo(bloqueoId), { hasta: dia(3), hastaVista: dia(5) }],
    ['POST', rutaLiberar(bloqueoId), undefined],
  ] as const;

describe('sin permiso', () => {
  it('sin token, con uno roto o sin firma: 401; sede ajena o ninguna: 403', async () => {
    const { p } = await apartado(rosa, centro.tipoId);
    const [cabeza, cuerpo] = tokenRosa.split('.');
    const sinFirma = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${cuerpo}.`;
    await sinTocar(async () => {
      for (const [metodo, ruta, pedido] of rutas(p.bloqueoId)) {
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

  it('camarera, mantenimiento y contador: 403, también con el cuerpo roto; administrador sí', async () => {
    const { p } = await apartado(rosa, centro.tipoId);
    await sinTocar(async () => {
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const [metodo, ruta, pedido] of rutas(p.bloqueoId)) {
          sinFuga(await llamar(metodo, ruta, pedido), 403, `${rol} ${metodo} ${ruta}`);
          sinFuga(await llamar(metodo, ruta, {}), 403, `${rol} ${ruta} vacío`);
        }
      }
    });
    sinFuga(await liberar(await como('administrador'), p.bloqueoId), 200, 'administrador');
  });

  it('la operadora de la plataforma no toca el hotel de un cliente', async () => {
    const { p } = await apartado(rosa, centro.tipoId);
    // La dueña de B, además operadora: ni por su cuenta ni eligiendo la sede de A.
    const { token } = await operador(hotelB);
    await sinTocar(async () => {
      for (const [metodo, ruta, pedido] of rutas(p.bloqueoId)) {
        sinFuga(await conToken(token, hotelA.sedeId)(metodo, ruta, pedido), 403, `A ${ruta}`);
        const enSuSede = await conToken(token, hotelB.sedeId)(metodo, ruta, pedido);
        expect([404, 409], enSuSede.texto).toContain(enSuSede.estado);
        sinFuga(enSuSede, enSuSede.estado, `B ${ruta}`);
      }
    });
  });

  it('no hay forma de verlos sueltos, cambiarlos de otro modo ni borrarlos', async () => {
    const { p } = await apartado(rosa, centro.tipoId);
    await sinTocar(async () => {
      for (const metodo of ['GET', 'PUT', 'PATCH', 'DELETE'])
        for (const ruta of [BLOQUEOS, `${BLOQUEOS}/${p.bloqueoId}`, rutaLiberar(p.bloqueoId)])
          sinFuga(await rosa(metodo, ruta, { soltado: false }), 404, `${metodo} ${ruta}`);
    });
  });
});

describe('lo de otro', () => {
  it('prorrogar o liberar lo de otra sede o empresa: igual que uno inventado', async () => {
    const { p: vecino } = await apartado(enPlaya, playa.tipoId);
    const { p: extraño } = await apartado(enB, ajeno.tipoId);
    await sinTocar(async () => {
      const inventado = await liberar(rosa, randomUUID());
      niega(inventado, 404, 'bloqueo.no_encontrado');
      for (const { bloqueoId } of [vecino, extraño])
        for (const r of [
          await liberar(rosa, bloqueoId),
          await plazo(rosa, bloqueoId, dia(3)),
          await plazo(rosa, bloqueoId, dia(7)),
        ])
          expect([r.estado, cuerpoDe(r)]).toEqual([404, cuerpoDe(inventado)]);
      for (const raro of ['x', '%00', "'%20OR%201=1--", `${vecino.bloqueoId}%20`, '..%2fgrupos'])
        expect([400, 404], raro).toContain((await liberar(rosa, raro)).estado);
    });
  });

  it('apartar para un grupo o de un tipo ajeno: lo mismo que uno inventado', async () => {
    const { p: vecino } = await apartado(enPlaya, playa.tipoId);
    const { p: extraño } = await apartado(enB, ajeno.tipoId);
    // Otra cuenta: apartar admite 10 por minuto.
    const luis = (await recepcionistas(1))[0]!.llamar;
    await sinTocar(async () => {
      const sinGrupo = await apartar(luis, masPara(randomUUID(), centro.tipoId));
      niega(sinGrupo, 404, 'grupo.no_encontrado');
      for (const { grupoId } of [vecino, extraño]) {
        const r = await apartar(luis, masPara(grupoId, centro.tipoId));
        expect([r.estado, cuerpoDe(r)]).toEqual([404, cuerpoDe(sinGrupo)]);
      }
      const sinTipo = await apartar(luis, pedidoBloqueo(randomUUID()));
      sinFuga(sinTipo, 409, 'tipo inventado');
      for (const { tipoId } of [playa, ajeno]) {
        const r = await apartar(luis, pedidoBloqueo(tipoId));
        expect([r.estado, cuerpoDe(r)]).toEqual([409, cuerpoDe(sinTipo)]);
      }
    });
  });

  it('repetir los ids de otra sede o empresa aparta lo propio, sin delatar ni tocar lo ajeno', async () => {
    const { p, r: antes } = await apartado(enB, ajeno.tipoId, 2);
    const ids = { bloqueoId: p.bloqueoId, grupoId: p.grupoId };
    const ana = (await recepcionistas(1))[0]!.llamar;
    const mio = await apartado(ana, centro.tipoId, 1, ids);
    const suyo = await apartado(enPlaya, playa.tipoId, 3, ids);
    expect(apartadasEn(mio.r)).toHaveLength(1);
    sinFuga(await liberar(ana, p.bloqueoId), 200, 'liberar la mía');
    expect((await ver(enB, p.grupoId)).json).toEqual(antes.json);
    expect((await ver(enPlaya, p.grupoId)).json).toEqual(suyo.r.json);
  });

  it('el id en mayúsculas es el mismo', async () => {
    const ana = (await recepcionistas(1))[0]!.llamar;
    const { p } = await apartado(ana, centro.tipoId);
    sinFuga(await liberar(ana, p.bloqueoId.toUpperCase()), 200, 'mayúsculas');
    expect((await guardado(p.bloqueoId))?.soltado).toBe(true);
  });
});

it('todo lo apartado quedó completo', integros);
