import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  reactivar,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { companiaDeReserva } from './apoyo-reserva-compania';
import type { Llamar } from './apoyo-invitaciones';
import {
  choque,
  conToken,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { pedir, usarIpsDesde } from './cliente';

/** Por cuál empresa viene la reserva (#92, entrega 3a): de otro hotel, archivada, inventada o escrita raro. */
const { hotelA, hotelB } = inject('entorno');
const NO_DISPONIBLE = 'reserva.compania_no_disponible';
let ana: Empleado;
let eva: Empleado;
let enB: Llamar;
let admin: Llamar;
let deB: Llamar;
let tipo: TipoSembrado;
let mia: CompaniaPedida;
let ajena: CompaniaPedida;

usarIpsDesde(17920);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 12);
  [ana, eva] = (await recepcionistas(2)) as [Empleado, Empleado];
  enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
  admin = await como('administrador');
  deB = await como('dueno', 'hotelB');
  mia = await conCompania(admin, { razonSocial: 'Viajes Propios' });
  ajena = await conCompania(deB, { razonSocial: 'Secreto Del Vecino' });
});
afterAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  await despedir();
});

describe('empresas que no se pueden usar', () => {
  it('de otro hotel, archivada, inventada o el id de otra cosa: el mismo 409 y no vende', async () => {
    const vieja = await conCompania(admin, { razonSocial: 'Secreto Archivado' });
    sinFuga(await admin('POST', archivar(vieja.companiaId)), 204, 'archivar');
    await sinVender(async () => {
      const inventada = await reservar(
        ana.llamar,
        pedido(tipo.tipoId, { companiaId: randomUUID() }),
      );
      for (const companiaId of [
        ajena.companiaId,
        ajena.companiaId.toUpperCase(),
        vieja.companiaId,
        hotelA.empresaId,
        hotelB.empresaId,
        tipo.tipoId,
        ana.miembroId,
      ]) {
        const r = await reservar(ana.llamar, pedido(tipo.tipoId, { companiaId }));
        choque(r, NO_DISPONIBLE, companiaId);
        expect(r.json, companiaId).toEqual(inventada.json);
        expect(r.texto).not.toMatch(/Secreto/);
      }
    });
  });

  it('el mismo id en los dos hoteles: cada reserva dice la suya, y archivar la de B no afecta a A', async () => {
    const { companiaId } = await conCompania(deB, { razonSocial: 'Gemela De B' });
    await conCompania(admin, { companiaId, razonSocial: 'Gemela De A' });
    sinFuga(await deB('POST', archivar(companiaId)), 204, 'archivar B');
    const { p, r } = await vendida(ana.llamar, tipo.tipoId, { companiaId });
    expect(r.json?.compania).toBe('Gemela De A');
    // El mismo pedido desde B no encuentra ni la reserva ni la empresa de A.
    const enOtro = await reservar(enB, p);
    expect(enOtro.estado, enOtro.texto).toBe(409);
    expect(enOtro.texto).not.toMatch(/Gemela/);
    expect((await enB('GET', `${RESERVAS}/${p.reservaId}`)).estado).toBe(404);
    expect((await enB('GET', RESERVAS)).texto).not.toMatch(/Gemela/);
  });

  it('archivarla después no cambia la reserva; una nueva solo se vende al reactivarla', async () => {
    const c = await conCompania(admin, { razonSocial: 'Va Y Vuelve' });
    const { companiaId } = c;
    const { p, r } = await vendida(ana.llamar, tipo.tipoId, { companiaId });
    sinFuga(await admin('POST', archivar(companiaId)), 204, 'archivar');
    expect((await reservar(ana.llamar, p)).json).toEqual(r.json);
    const vista = await ana.llamar('GET', `${RESERVAS}/${p.reservaId}`);
    expect(vista.json?.compania).toBe('Va Y Vuelve');
    const otra = pedido(tipo.tipoId, { companiaId });
    await sinVender(async () => choque(await reservar(ana.llamar, otra), NO_DISPONIBLE));
    sinFuga(await admin('POST', reactivar(companiaId)), 204, 'reactivar');
    sinFuga(await reservar(ana.llamar, otra), 201, 'reactivada');
  });
});

describe('entradas hostiles', () => {
  const RAROS: unknown[] = [
    ...['', ' ', 'null', 'x', '__proto__', '1', "' OR 1=1 --", '\u0000', 'a'.repeat(50_000)],
    ...[0, 1, true, false, [], {}, [null], { $ne: null }],
  ];
  it('ids de otro tipo o mal escritos: 400 en su campo, sin vender', () =>
    sinVender(async () => {
      const id = mia.companiaId;
      const casi = [`{${id}}`, `${id} `, `urn:uuid:${id}`, id.replaceAll('-', ''), [id], { id }];
      const valores = [...RAROS, ...casi];
      for (const [i, companiaId] of valores.entries()) {
        const muestra = String(JSON.stringify(companiaId)).slice(0, 60);
        // Reservar admite 20 por minuto y cuenta.
        const quien = (i % 2 ? ana : eva).token;
        const llamar = i < 16 ? (await otra()).llamar : conToken(quien, hotelA.sedeId);
        const r = await reservar(llamar, pedido(tipo.tipoId, { companiaId }));
        sinFuga(r, 400, muestra);
        expect(Object.keys(r.json?.campos ?? {}), muestra).toEqual(['companiaId']);
      }
    }));

  it('otros nombres para lo mismo no se aceptan ni se ignoran', () =>
    sinVender(async () => {
      const { llamar } = await otra();
      for (const extra of [
        { compania: 'Viajes Propios' },
        { compania: mia },
        { compania_id: mia.companiaId },
        { CompaniaId: mia.companiaId },
        { companiaId: mia.companiaId, empresaId: hotelB.empresaId },
        { companiaId: mia.companiaId, archivada: false },
        { huesped: { companiaId: mia.companiaId } },
      ])
        expect(
          (await reservar(llamar, pedido(tipo.tipoId, extra))).estado,
          JSON.stringify(extra),
        ).toBe(400);
    }));

  it('en mayúsculas es la misma: la vende y el reintento en minúsculas la devuelve', async () => {
    const { llamar } = await otra();
    const p = pedido(tipo.tipoId, { companiaId: mia.companiaId.toUpperCase() });
    const r = await reservar(llamar, p);
    sinFuga(r, 201, 'mayúsculas');
    expect((await reservar(llamar, { ...p, companiaId: mia.companiaId })).json).toEqual(r.json);
    expect(await companiaDeReserva(p.reservaId)).toEqual([mia.companiaId]);
  });

  it('sin sesión, desde otro hotel o en una sede sin rol: 401 o 403, sin decir si existe', () =>
    sinVender(async () => {
      const cuerpo = pedido(tipo.tipoId, { companiaId: mia.companiaId });
      sinFuga(await pedir('POST', RESERVAS, { cuerpo }), 401, 'sin sesión');
      for (const sede of [hotelB.sedeId, hotelA.sedeSinRol])
        sinFuga(await reservar(conToken(eva.token, sede), cuerpo), 403, sede);
    }));
});

let otras: Empleado[] = [];
let turno = 0;
/** Una cuenta con cupo: cambia cada ocho pedidos. */
async function otra(): Promise<Empleado> {
  if (turno % 8 === 0) otras = await recepcionistas(1);
  turno += 1;
  return otras[0]!;
}
