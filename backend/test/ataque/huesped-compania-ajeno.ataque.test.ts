import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  OPCIONES,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { consultar } from './apoyo-habitaciones';
import {
  asociar,
  fotoHuespedes,
  iguales,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  ruta,
  sembrarFicha,
} from './apoyo-huespedes';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** La empresa del huésped (#92) desde otro hotel, otra sede, otro rol y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
let ana: Empleado;
let admin: Llamar;
let deB: Llamar;
let leido: Leido;
let mia: CompaniaPedida;
let ajena: CompaniaPedida;
let deA: string;
let fichaB: string;

usarIpsDesde(15872);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  leido = await ponerContacto('hotelA');
  ana = (await recepcionistas(1))[0]!;
  admin = await como('administrador');
  deB = await como('dueno', 'hotelB');
  mia = await conCompania(admin, { razonSocial: 'Viajes Propios' });
  ajena = await conCompania(deB, { razonSocial: 'Secreto Del Vecino' });
  deA = (await sembrarFicha('hotelA', leido)).huespedId;
  fichaB = (await sembrarFicha('hotelB', await ponerContacto('hotelB'))).huespedId;
});
afterAll(async () => {
  await limpiarHuespedes();
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

async function sinCambios(trabajo: () => Promise<void>): Promise<void> {
  const foto = async () => [await fotoHuespedes('hotelA'), await fotoHuespedes('hotelB')];
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}
const intentos = (): [string, string, unknown][] => [
  ['PUT', ruta(deA, '/compania'), { companiaId: mia.companiaId, version: 1 }],
  ['PUT', ruta(deA, '/compania'), { companiaId: null, version: 1 }],
  ['POST', OPCIONES, { texto: '' }],
];

describe('entre hoteles', () => {
  it('la ficha de otro hotel: el mismo 404 que una inventada, con empresa propia, ajena o ninguna', () =>
    sinCambios(async () => {
      for (const companiaId of [mia.companiaId, ajena.companiaId, null]) {
        const inventada = await asociar(ana.llamar, randomUUID(), companiaId);
        for (const id of [fichaB, fichaB.toUpperCase(), '__proto__', '%00', '1%27', `{${deA}}`]) {
          const r = await asociar(ana.llamar, id, companiaId);
          sinFuga(r, 404, id);
          iguales(r, inventada, id);
        }
      }
    }));

  it('la empresa de otro hotel: el mismo 404 que una inventada', () =>
    sinCambios(async () => {
      const inventada = await asociar(ana.llamar, deA, randomUUID());
      expect(codigo(inventada)).toBe('huesped.compania_no_encontrada');
      for (const id of [ajena.companiaId, ajena.companiaId.toUpperCase(), fichaB, hotelB.sedeId]) {
        const r = await asociar(ana.llamar, deA, id);
        sinFuga(r, 404, id);
        iguales(r, inventada, id);
      }
    }));

  it('las opciones nunca traen ni insinúan las ajenas', async () => {
    const nit = String(ajena.nit);
    for (const texto of ['', 'Secreto', 'secreto vecino', nit, nit.slice(0, 5), '%', '_'])
      expect((await ana.llamar('POST', OPCIONES, { texto })).texto).not.toMatch(
        new RegExp(`Secreto|${ajena.companiaId}`),
      );
    const r = await ana.llamar('POST', OPCIONES, { texto: nit });
    expect(r.json).toEqual({ companias: [], hayMas: false });
  });

  it('el mismo id en los dos hoteles: cada ficha muestra la suya, y archivar la de B no toca la de A', async () => {
    const { companiaId } = await conCompania(deB, { razonSocial: 'Gemela De B' });
    await conCompania(admin, { companiaId, razonSocial: 'Gemela De A' });
    const { huespedId } = await sembrarFicha('hotelA', leido);
    sinFuga(await deB('POST', archivar(companiaId)), 204, 'archiva B');
    const r = await asociar(ana.llamar, huespedId, companiaId);
    sinFuga(r, 200, 'asociar');
    expect(r.json?.compania).toMatchObject({ razonSocial: 'Gemela De A', archivada: false });
  });
});

describe('quién puede', () => {
  it('sin sesión, token roto, de otro hotel o sede sin rol: 401 o 403', () =>
    sinCambios(async () => {
      const [b] = await recepcionistas(1, 'hotelB');
      for (const [metodo, r, cuerpo] of intentos()) {
        sinFuga(await pedir(metodo, r, { cuerpo, desde: ipNueva() }), 401, 'sin sesión');
        for (const [estado, token, sede] of [
          [401, `${ana.token.slice(0, -4)}AAAA`, hotelA.sedeId],
          [403, ana.token, hotelA.sedeSinRol],
          [403, ana.token, hotelB.sedeId],
          [403, b!.token, hotelA.sedeId],
        ] as const)
          sinFuga(await conToken(token, sede)(metodo, r, cuerpo), estado, `${metodo} ${sede}`);
      }
    }));

  it('ama de llaves, mantenimiento, contador y sin rol: 403 con un token de antes', () =>
    sinCambios(async () => {
      const [e] = await recepcionistas(1);
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador', null]) {
        await consultar(
          rol
            ? 'UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1'
            : 'DELETE FROM roles_sede WHERE miembro_id = $1 AND $2::text IS NULL',
          [e!.miembroId, rol],
        );
        for (const v of intentos()) sinFuga(await e!.llamar(...v), 403, `${rol} ${v[1]}`);
      }
    }));

  it('companias.ver no abre lo demás: recepción sigue sin buscar, ver ni archivar', async () => {
    for (const [metodo, r, cuerpo] of [
      ['POST', '/api/v1/companias/busquedas', { texto: '', archivadas: false }],
      ['GET', `/api/v1/companias/${mia.companiaId}`, undefined],
      ['PATCH', `/api/v1/companias/${mia.companiaId}`, { version: 1, credito: null }],
      ['POST', archivar(mia.companiaId), undefined],
    ] as const)
      sinFuga(await ana.llamar(metodo, r, cuerpo), 403, `${metodo} ${r}`);
  });
});
