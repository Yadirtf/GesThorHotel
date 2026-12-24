import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras, quitarAdministradoras } from './apoyo-anular';
import {
  abrir,
  CAJA,
  cerrada,
  cerrar,
  conCaja,
  guardada,
  idsDe,
  listar,
  mia,
  niega,
  NO_ESTA,
  sinFuga,
  sinTocarCajas,
  TURNOS,
  uno,
} from './apoyo-caja';
import { limpiarFolios } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién llega a una caja (#97): sin sesión, otro rol, otra persona, otra sede y otra empresa. */
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
let ana: Empleado;
let bea: Empleado;
let enPlaya: Empleado;
let deB: Empleado;
let jefa: Empleado;
let deAna: string;
let dePlaya: string;
let ajena: string;

usarIpsDesde(27136);
beforeAll(async () => {
  await limpiarFolios();
  [ana, bea] = (await recepcionistas(2)) as [Empleado, Empleado];
  enPlaya = (await recepcionistas(1, 'hotelA', playa))[0]!;
  deB = (await recepcionistas(1, 'hotelB'))[0]!;
  jefa = (await administradoras(1))[0]!;
  deAna = await conCaja(ana.llamar);
  dePlaya = await conCaja(enPlaya.llamar);
  ajena = await conCaja(deB.llamar);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

/** Las cinco puertas, con esa caja donde cabe. */
const puertas = (llamar: Llamar, id: string) =>
  Promise.all([
    ...[mia(llamar), listar(llamar, 'abiertas'), abrir(llamar, randomUUID())],
    ...[uno(llamar, id), cerrar(llamar, id)],
  ]);
async function cerradas(llamar: Llamar, id: string, estado: number, muestra: string) {
  for (const r of await puertas(llamar, id)) sinFuga(r, estado, muestra);
}

describe('sin permiso', () => {
  it('sin token, inventado, alterado o sin firma: 401', () =>
    sinTocarCajas(async () => {
      const [cabeza, carga, firma] = ana.token.split('.') as [string, string, string];
      const sinFirma = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
      for (const token of [
        ...['', 'x.y.z', `${cabeza}.${carga}.`, `${sinFirma}.${carga}.`],
        `${cabeza}.${carga}.${[...firma].reverse().join('')}`,
      ])
        await cerradas(conToken(token, hotelA.sedeId), deAna, 401, `token ${token.slice(0, 8)}`);
    }));

  it('solo con la cookie (CSRF): 401', () =>
    sinTocarCajas(async () => {
      for (const ruta of [TURNOS, `${TURNOS}/${deAna}/cierre`]) {
        const Cookie = `__Host-gesthor_sesion=${ana.token}`;
        const r = await pedir('POST', ruta, {
          cuerpo: { turnoId: randomUUID(), base: '0.00' },
          cabeceras: { ...deLaApp(), Cookie, 'X-Gesthor-Sede': hotelA.sedeId },
          desde: ipNueva(),
        });
        sinFuga(r, 401, ruta);
      }
    }));

  it('limpieza, mantenimiento, contador o sin rol: 403, aunque tenga una caja abierta', async () => {
    const roles = ['ama-de-llaves', 'mantenimiento', 'contador', null];
    const personal = await recepcionistas(roles.length);
    const suya = await conCaja(personal[0]!.llamar);
    await sinTocarCajas(async () => {
      for (const [i, { miembroId, llamar }] of personal.entries()) {
        const rol = roles[i];
        await (rol
          ? consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol])
          : consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [miembroId]));
        for (const id of [suya, deAna]) await cerradas(llamar, id, 403, rol ?? 'sin rol');
      }
    });
    // La suya no queda huérfana: la cierra quien supervisa.
    expect(cerrada(await cerrar(jefa.llamar, suya))).toBe(true);
  });
});

describe('la caja de otro', () => {
  it('recepción no la ve, no la lista ni la cierra: igual que una que no existe', () =>
    sinTocarCajas(async () => {
      const nada = [await uno(bea.llamar, randomUUID()), await cerrar(bea.llamar, randomUUID())];
      const rs = [await uno(bea.llamar, deAna), await cerrar(bea.llamar, deAna)];
      for (const r of rs) niega(r, 404, NO_ESTA);
      expect(rs.map((r) => r.texto)).toEqual(nada.map((r) => r.texto));
      for (const estado of ['abiertas', 'cerradas'])
        expect(idsDe(await listar(bea.llamar, estado))).toEqual([]);
      for (const resto of [`&miembroId=${ana.miembroId}`, '&supervisa=true', '&de=todos'])
        sinFuga(await listar(bea.llamar, 'abiertas', resto), 400, resto);
      const r = await mia(bea.llamar);
      sinFuga(r, 200, 'otras abiertas');
      expect(r.json?.abierta).toBeNull();
      // Se dice quién más tiene una abierta, no cuál ni con cuánto.
      const otras = r.json?.otrasAbiertas as object[];
      for (const o of otras) expect(Object.keys(o).sort()).toEqual(['abiertaEn', 'nombre']);
      expect(r.texto).not.toMatch(new RegExp(`${deAna}|${dePlaya}|${ajena}|50000`));
      expect(otras).toHaveLength(1);
    }));

  it('de otra sede u otra empresa: 404, también para quien supervisa', () =>
    sinTocarCajas(async () => {
      for (const id of [dePlaya, ajena]) {
        niega(await uno(jefa.llamar, id), 404, NO_ESTA);
        niega(await cerrar(jefa.llamar, id), 404, NO_ESTA);
      }
      for (const { llamar } of [enPlaya, deB]) {
        niega(await uno(llamar, deAna), 404, NO_ESTA);
        niega(await cerrar(llamar, deAna), 404, NO_ESTA);
      }
      expect(idsDe(await listar(jefa.llamar, 'abiertas'))).toEqual([deAna]);
    }));

  it('con la sede de otro en la cabecera: 403', () =>
    sinTocarCajas(async () => {
      for (const sede of [playa, hotelB.sedeId, randomUUID(), `${hotelA.sedeId},${playa}`])
        await cerradas(conToken(jefa.token, sede), dePlaya, 403, sede);
    }));
});

describe('el mismo id', () => {
  it('con otra base, de otra persona o en otra sede: 409 y no abre nada', () =>
    sinTocarCajas(async () => {
      niega(await abrir(ana.llamar, deAna, '50001.00'), 409, 'caja.ya_abierta');
      niega(await abrir(bea.llamar, deAna), 409, 'caja.id_en_uso');
      niega(await abrir(bea.llamar, dePlaya), 409, 'caja.id_en_uso');
      niega(await abrir(ana.llamar, randomUUID()), 409, 'caja.ya_abierta');
      sinFuga(await abrir(ana.llamar, deAna.toUpperCase()), 200, 'el mismo pedido');
    }));

  it('el de una caja de otra empresa abre la propia y ninguna toca a la otra', async () => {
    await conCaja(bea.llamar, ajena);
    expect(cerrada(await cerrar(bea.llamar, ajena.toUpperCase()))).toBe(true);
    expect((await guardada(ajena))?.eventos).toEqual(['abierta', 'cerrada']);
    expect(await guardada(ajena, hotelB.empresaId)).toMatchObject({ cerradoPor: null, arqueo: [] });
    expect((await mia(deB.llamar)).json?.abierta).toMatchObject({ id: ajena });
    // El reintento de una que ya se cerró no la vuelve a abrir.
    niega(await abrir(bea.llamar, ajena), 409, 'caja.ya_cerrada');
    expect((await mia(bea.llamar)).json?.abierta).toBeNull();
  });
});

it('nada de la caja se guarda en caché y no hay más puertas', async () => {
  for (const r of await puertas(ana.llamar, deAna).then((rs) => [rs[0]!, rs[1]!, rs[3]!, rs[4]!]))
    expect(r.cabeceras['cache-control']).toContain('no-store');
  const nueva = await conCaja(bea.llamar);
  await sinTocarCajas(async () => {
    for (const metodo of ['PUT', 'PATCH', 'DELETE'])
      for (const ruta of [CAJA, TURNOS, `${TURNOS}/${nueva}`, `${TURNOS}/${nueva}/cierre`])
        sinFuga(await jefa.llamar(metodo, ruta, { base: '1.00' }), 404, `${metodo} ${ruta}`);
  });
});
