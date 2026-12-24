import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  type CompaniaPedida,
  conCompania,
  FUGA_COMPANIAS,
  muestra,
  OPCIONES,
  rellenar,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { registroDesde } from './apoyo-habitaciones';
import {
  asociadaEnBase,
  asociar,
  ficha,
  HUESPEDES,
  type Leido,
  letra,
  limpiarHuespedes,
  ponerContacto,
  ruta,
  sembrarFicha,
} from './apoyo-huespedes';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { porTurnos } from './apoyo-planes';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos raros al asociar una empresa y al buscar opciones (#92). */
const { hotelA } = inject('entorno');
let personal: Empleado[];
let alguien: () => Llamar;
let leido: Leido;
let agencia: CompaniaPedida;
let id: string;
let marca: number;

usarIpsDesde(16640);
beforeAll(async () => {
  marca = registroDesde().length;
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  leido = await ponerContacto('hotelA');
  personal = await recepcionistas(4);
  alguien = porTurnos(personal);
  agencia = await conCompania(await como('administrador'), { razonSocial: 'Ñandú 100% _Tour_' });
  id = (await sembrarFicha('hotelA', leido)).huespedId;
});
afterAll(async () => {
  await limpiarHuespedes();
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});
const crudo = (metodo: string, camino: string, texto: string, tipo = 'application/json') =>
  pedir(metodo, camino, {
    crudo: texto,
    cabeceras: {
      ...{ Authorization: `Bearer ${personal[0]!.token}`, 'X-Gesthor-Sede': hotelA.sedeId },
      'Content-Type': tipo,
    },
    desde: ipNueva(),
  });

describe('entradas al asociar', () => {
  it('tipos cambiados, campos de más y versiones imposibles: 400 y nada cambia', async () => {
    const bueno = { companiaId: agencia.companiaId, version: 1 };
    for (const cuerpo of [
      ...[undefined, '', 'null', 0, false, [], {}, [bueno.companiaId], "' OR 1=1--"].map((c) => ({
        ...{ version: 1, companiaId: c },
      })),
      ...[`{${bueno.companiaId}}`, `urn:uuid:${bueno.companiaId}`, ` ${bueno.companiaId}`].map(
        (companiaId) => ({ version: 1, companiaId }),
      ),
      { ...bueno, companiaId: `${bueno.companiaId}${letra(0)}` },
      { ...bueno, companiaId: 'a'.repeat(5000) },
      ...[undefined, null, 0, -1, 1.5, '1', true, [1], 2_147_483_648, 1e300].map((version) => ({
        ...{ ...bueno, version },
      })),
      { ...bueno, empresaId: hotelA.empresaId },
      { ...bueno, huespedId: randomUUID() },
      { ...bueno, archivada: false },
      { ...bueno, compania: { razonSocial: 'Otra' } },
      ...[[], [bueno], 'texto', null, 7],
    ]) {
      const r = await alguien()('PUT', ruta(id, '/compania'), cuerpo);
      sinFuga(r, 400, muestra(cuerpo));
    }
    for (const texto of [
      ...['', '{', '{"companiaId":null', `{"companiaId":null,"version":1,"__proto__":{"a":1}}`],
      `{"companiaId":null,"version":1,"constructor":{"prototype":{"a":1}}}`,
    ])
      sinFuga(await crudo('PUT', ruta(id, '/compania'), texto), 400, muestra(texto));
    const enorme = await crudo('PUT', ruta(id, '/compania'), `{"a":"${'x'.repeat(2_000_000)}"}`);
    sinFuga(enorme, 413, 'enorme');
    expect(await asociadaEnBase(id)).toMatchObject({ compania: null, version: 1 });
  });

  it('identificadores válidos que no existen: 404', async () => {
    for (const c of [
      ...['00000000-0000-0000-0000-000000000000', 'ffffffff-ffff-ffff-ffff-ffffffffffff'],
      ...[id, hotelA.sedeId, hotelA.empresaId],
    ])
      expect(codigo(await asociar(alguien(), id, c)), c).toBe('huesped.compania_no_encontrada');
  });

  it('la empresa no entra por registrar ni por corregir: 400', async () => {
    const extra = [{ companiaId: agencia.companiaId }, { compania_id: agencia.companiaId }];
    for (const e of [...extra, { compania: { companiaId: agencia.companiaId } }]) {
      sinFuga(await alguien()('POST', HUESPEDES, { ...ficha(leido), ...e }), 400, muestra(e));
      sinFuga(await alguien()('PATCH', ruta(id), { version: 1, ...e }), 400, muestra(e));
    }
  });

  it('otros métodos en la misma ruta no existen', async () => {
    for (const metodo of ['GET', 'POST', 'PATCH', 'DELETE'])
      sinFuga(await alguien()(metodo, ruta(id, '/compania'), undefined), 404, metodo);
    sinFuga(await alguien()('GET', `${OPCIONES}?texto=a`), 403, 'GET cae en la ficha de compañías');
  });
});

describe('opciones', () => {
  it('textos hostiles: nunca 500, y los comodines de SQL son texto', async () => {
    for (const texto of [
      ...["'; DROP TABLE companias;--", '\\', '(((', '9'.repeat(200), '- - -', '900.373.913-4-4'],
      ...[letra(0x202e), letra(0x1f3e8), letra(0xd800), 'n'.repeat(200), 'ñ '.repeat(100)],
      ...[letra(0), `Ñan${letra(0)}`, '٣٤٥', `n${letra(0x303)}andu`],
    ]) {
      const r = await alguien()('POST', OPCIONES, { texto });
      expect([200, 400], muestra(texto)).toContain(r.estado);
      sinFuga(r, r.estado, muestra(texto));
    }
    for (const cuerpo of [
      ...[
        {},
        [],
        null,
        { texto: 1 },
        { texto: null },
        { texto: ['a'] },
        { texto: 'a'.repeat(201) },
      ],
      ...[
        { texto: '', archivadas: true },
        { texto: '', maximo: 1000 },
        { texto: '', sedeId: '' },
      ],
    ])
      sinFuga(await alguien()('POST', OPCIONES, cuerpo), 400, muestra(cuerpo));
  });

  it('nunca más de 10, sin las archivadas, y el aviso de que hay más', async () => {
    await rellenar(hotelA.empresaId, 30);
    const r = await alguien()('POST', OPCIONES, { texto: 'Relleno' });
    expect([(r.json!.companias as unknown[]).length, r.json!.hayMas]).toEqual([10, true]);
    await vaciarCompanias();
    await rellenar(hotelA.empresaId, 10, true);
    for (const texto of ['', 'Relleno', '1000'])
      expect((await alguien()('POST', OPCIONES, { texto })).json).toEqual({
        ...{ companias: [], hayMas: false },
      });
  });
});

it('nada de lo anterior dejó SQL ni nombres internos en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_COMPANIAS);
});
