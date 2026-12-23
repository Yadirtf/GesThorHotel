import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  cotizar,
  cuerpo,
  guardada,
  limpiar,
  mover,
  niega,
  sinCambios,
  sinFuga,
} from './apoyo-cambios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { personalCon } from './apoyo-estados';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { pedir, usarIpsDesde } from './cliente';

/** Mover y cambiar fechas (#85): de quién es la reserva, a dónde pasa y quién puede. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let [rosa, enPlaya, enB]: Empleado[] = [];
let [mio, vecino, ajeno]: TipoSembrado[] = [];
let [mia, deVecino, deAjeno] = ['', '', ''];

usarIpsDesde(1536);
beforeAll(async () => {
  await limpiar();
  mio = await enVenta(await como('dueno'), 3);
  vecino = await enVenta(await como('dueno', 'hotelA', playaId), 2);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 2);
  [rosa] = await recepcionistas(1);
  [enPlaya] = await recepcionistas(1, 'hotelA', playaId);
  [enB] = await recepcionistas(1, 'hotelB');
  const vender = async (e: Empleado, t: TipoSembrado) =>
    (await vendida(e.llamar, t.tipoId, { habitacionId: t.ids[0] })).p.reservaId;
  mia = await vender(rosa!, mio);
  deVecino = await vender(enPlaya!, vecino);
  deAjeno = await vender(enB!, ajeno);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

describe('aislamiento', () => {
  it('una reserva de otra sede o empresa responde igual que una que no existe', () =>
    sinCambios(async () => {
      const nada = await mover(rosa!.llamar, randomUUID(), cuerpo(mio!.ids[1]!));
      sinFuga(nada, 404, 'inventada');
      for (const id of [
        deVecino,
        deAjeno,
        deAjeno.toUpperCase(),
        'x',
        '%00',
        "'; DROP TABLE estadias--",
      ])
        for (const destino of [mio!.ids[1]!, vecino!.ids[1]!, ajeno!.ids[1]!]) {
          const ruta = encodeURIComponent(id);
          for (const r of [
            await mover(rosa!.llamar, ruta, cuerpo(destino)),
            await cotizar(rosa!.llamar, ruta, destino),
          ]) {
            sinFuga(r, 404, `${id} ${destino}`);
            expect(r.json).toEqual(nada.json);
          }
        }
    }));

  it('una habitación de otra sede o empresa responde igual que una inventada', () =>
    sinCambios(async () => {
      const llamar = rosa!.llamar;
      const nada = await mover(llamar, mia, cuerpo(randomUUID()));
      niega(nada, 'reserva.habitacion_no_disponible');
      // La primera de cada una está ocupada esas noches: no debe notarse.
      for (const ids of [vecino!.ids, ajeno!.ids])
        for (const id of [ids[0]!, ids[1]!, ids[1]!.toUpperCase()]) {
          expect((await mover(llamar, mia, cuerpo(id))).json).toEqual(nada.json);
          expect((await cotizar(llamar, mia, id)).json).toEqual(nada.json);
        }
    }));

  it('con otra sede activa, sin sede o con una ajena, no se toca nada', () =>
    sinCambios(async () => {
      for (const sede of [playaId, hotelB.sedeId, randomUUID(), ''])
        for (const id of [mia, deVecino, deAjeno]) {
          const llamar = conToken(rosa!.token, sede);
          for (const r of [
            await mover(llamar, id, cuerpo(mio!.ids[1]!)),
            await cotizar(llamar, id, mio!.ids[1]!),
          ])
            expect([400, 403], `${sede} ${r.texto}`).toContain(r.estado);
        }
      // La dueña ve las dos sedes: solo cuenta la activa.
      const dueno = await como('dueno');
      sinFuga(await mover(dueno, deVecino, cuerpo(vecino!.ids[1]!)), 404, 'de la otra sede');
      niega(await mover(dueno, mia, cuerpo(vecino!.ids[1]!)), 'reserva.habitacion_no_disponible');
    }));

  it('en mayúsculas es la misma reserva y la misma habitación', async () => {
    const pedido = cuerpo(mio!.ids[1]!.toUpperCase());
    sinFuga(await mover(rosa!.llamar, mia.toUpperCase(), pedido), 200, 'mayúsculas');
    sinFuga(await mover(rosa!.llamar, mia, cuerpo(mio!.ids[1]!)), 200, 'repetida');
    expect(await guardada(mia)).toMatchObject({ habitacion: mio!.ids[1], version: 2, eventos: 1 });
  });
});

it('sin sesión, 401; los roles que no venden, 403', () =>
  sinCambios(async () => {
    const pedido = cuerpo(mio!.ids[2]!, undefined, { versionVista: 2 });
    const [cabeza, carga] = rosa!.token.split('.');
    for (const token of ['', 'x', `${cabeza}.${carga}.AAAA`]) {
      const cabeceras = { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId };
      const ruta = `${RESERVAS}/${mia}/estadia`;
      sinFuga(await pedir('PUT', ruta, { cuerpo: pedido, cabeceras }), 401, token);
      sinFuga(await pedir('PUT', ruta, { cuerpo: pedido }), 401, 'sin token');
    }
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      const { llamar } = await personalCon(rol);
      sinFuga(await mover(llamar, mia, pedido), 403, rol);
      sinFuga(await cotizar(llamar, mia, mio!.ids[2]!), 403, rol);
    }
  }));
