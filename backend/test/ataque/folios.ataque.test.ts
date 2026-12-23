import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  folioDe,
  limpiarFolios,
  niega,
  pagar,
  pago,
  saldoDe,
  sinAnotar,
  sinFuga,
  ver,
} from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién llega a la cuenta de una reserva (#86): sin sesión, otra empresa, otra sede, otro rol e ids ajenos. */
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
let ana: Empleado;
let enPlaya: Empleado;
let deB: Empleado;
let tipoB: string;
let mia: string;
let vecina: string;
let ajena: string;

usarIpsDesde(3072);
beforeAll(async () => {
  await limpiarFolios();
  const { tipoId } = await enVenta(await como('dueno'), 6);
  const vecino = await enVenta(await como('dueno', 'hotelA', playa), 2);
  ({ tipoId: tipoB } = await enVenta(await como('dueno', 'hotelB'), 3));
  ana = (await recepcionistas(1))[0]!;
  enPlaya = (await recepcionistas(1, 'hotelA', playa))[0]!;
  deB = (await recepcionistas(1, 'hotelB'))[0]!;
  mia = await desdeHoy(ana.llamar, tipoId);
  vecina = await desdeHoy(enPlaya.llamar, vecino.tipoId);
  ajena = await desdeHoy(deB.llamar, tipoB);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

/** Las cuatro puertas de esa reserva. */
const puertas = (llamar: Llamar, id: string) =>
  Promise.all([
    ver(llamar, id),
    cargar(llamar, id),
    pagar(llamar, id),
    llamar('GET', `${RESERVAS}/${id}`),
  ]);
async function cerradas(llamar: Llamar, id: string, estado: number, muestra: string) {
  for (const r of await puertas(llamar, id)) {
    sinFuga(r, estado, muestra);
    expect(r.texto, muestra).not.toMatch(/240000|120000|"numero"|"noches"/);
  }
}

describe('sin permiso', () => {
  it('sin token, inventado, alterado o sin firma: 401', () =>
    sinAnotar(async () => {
      const [cabeza, carga, firma] = ana.token.split('.') as [string, string, string];
      const sinFirma = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
      for (const token of [
        ...['', 'x.y.z', `${cabeza}.${carga}.`, `${sinFirma}.${carga}.`],
        `${cabeza}.${carga}.${[...firma].reverse().join('')}`,
      ])
        await cerradas(conToken(token, hotelA.sedeId), mia, 401, `token ${token.slice(0, 8)}`);
    }));

  it('con las cookies y sin token (CSRF): 401', () =>
    sinAnotar(async () => {
      for (const cabeceras of [{}, deLaApp()]) {
        const r = await pedir('POST', `${folioDe(mia)}/pagos`, {
          cuerpo: pago(),
          cabeceras: {
            ...cabeceras,
            Cookie: `__Host-gesthor_sesion=${ana.token}`,
            'X-Gesthor-Sede': hotelA.sedeId,
          },
          desde: ipNueva(),
        });
        sinFuga(r, 401, 'solo cookie');
      }
    }));

  it('limpieza, mantenimiento, contador o sin rol: 403', () =>
    sinAnotar(async () => {
      const personal = await recepcionistas(4);
      const roles = ['ama-de-llaves', 'mantenimiento', 'contador', null];
      for (const [i, { miembroId, llamar }] of personal.entries()) {
        const rol = roles[i];
        await (rol
          ? consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol])
          : consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [miembroId]));
        await cerradas(llamar, mia, 403, rol ?? 'sin rol');
      }
    }));
});

describe('ids ajenos', () => {
  it('la sede de otro en la cabecera: 403', () =>
    sinAnotar(async () => {
      for (const sede of [playa, hotelB.sedeId, randomUUID(), `${hotelA.sedeId},${playa}`])
        for (const id of [mia, vecina, ajena])
          await cerradas(conToken(ana.token, sede), id, 403, sede);
    }));

  it('la reserva de otra sede u otra empresa responde igual que una que no existe', () =>
    sinAnotar(async () => {
      const dueno = await como('dueno');
      for (const llamar of [ana.llamar, dueno]) {
        const nada = await puertas(llamar, randomUUID());
        for (const id of [vecina, ajena]) {
          await cerradas(llamar, id, 404, id);
          const rs = await puertas(llamar, id);
          expect(rs.map((r) => r.texto)).toEqual(nada.map((r) => r.texto));
        }
      }
      await cerradas(deB.llamar, mia, 404, 'B sobre A');
      await cerradas(enPlaya.llamar, mia, 404, 'Playa sobre Centro');
    }));

  it('ids raros en la ruta: 404 sin rastro', () =>
    sinAnotar(async () => {
      for (const id of [
        ...['x', '0', 'null', `${mia}'--`, `${mia}%00`, `${mia}%0a`, `{${mia}}`, '__proto__'],
        ...[mia.replaceAll('-', ''), '%F0%9F%8F%A8', 'a'.repeat(3000)],
      ])
        await cerradas(ana.llamar, id, 404, id.slice(0, 50));
    }));
});

describe('el mismo movimientoId', () => {
  it('en otra reserva o en otra sede: 409 y no se anota; en otra empresa es otro', async () => {
    const uno = pago({ monto: '1000.00' });
    sinFuga(await pagar(ana.llamar, mia, uno), 200, 'primero');
    const { tipoId } = await enVenta(await como('dueno'), 1);
    const otra = await desdeHoy(ana.llamar, tipoId);
    await sinAnotar(async () => {
      niega(await pagar(ana.llamar, otra, uno), 409, 'folio.id_en_uso');
      const deSede = await pagar(enPlaya.llamar, vecina, uno);
      niega(deSede, 409, 'folio.id_en_uso');
      expect(deSede.texto).not.toMatch(/Centro|1000/);
      const comoConsumo = consumo({ movimientoId: uno.movimientoId });
      niega(await cargar(ana.llamar, mia, comoConsumo), 409, 'folio.id_en_uso');
      niega(await cargar(enPlaya.llamar, vecina, comoConsumo), 409, 'folio.id_en_uso');
    });
    sinFuga(await pagar(deB.llamar, ajena, uno), 200, 'en B');
    expect(await saldoDe(ana.llamar, mia)).toBe('239000.00');
    expect(await saldoDe(deB.llamar, ajena)).toBe('239000.00');
  });

  it('una reserva con el mismo id en dos empresas: cada una ve y paga la suya', async () => {
    const gemela = await desdeHoy(deB.llamar, tipoB, { reservaId: mia });
    expect(gemela).toBe(mia);
    const antes = await ver(ana.llamar, mia);
    sinFuga(await cargar(deB.llamar, mia, consumo({ concepto: 'Solo de B' })), 200, 'consumo en B');
    expect((await ver(ana.llamar, mia)).json).toEqual(antes.json);
    expect(await saldoDe(deB.llamar, mia)).toBe('245000.00');
    expect(await anotados(mia, hotelB.empresaId)).toHaveLength(1);
  });
});
