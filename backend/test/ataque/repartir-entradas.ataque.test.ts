import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  niega,
  pagar,
  pago,
  rellenarFolio,
  sinAnotar,
  sinFuga,
  turnos,
  ver,
} from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import {
  type Cargo,
  consumido,
  cuadra,
  enviar,
  guardados,
  repartida,
  repartir,
  reparto,
  rutaReparto,
} from './apoyo-repartos';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos hostiles contra dividir la cuenta (#96): porcentajes, versiones, cargos y cuentas que no existen. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
const INVALIDO = 'folio.reparto_invalido';
let personal: Empleado[];
let tipoId: string;
let id: string;
let agua: string;
const alguien = turnos(() => personal);
const crudo = (texto: string) =>
  pedir('POST', rutaReparto(id), {
    crudo: texto,
    cabeceras: {
      Authorization: `Bearer ${personal[0]!.token}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    },
    desde: ipNueva(),
  });

usarIpsDesde(23808);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 6));
  personal = await recepcionistas(16);
  id = await desdeHoy(alguien(), tipoId);
  agua = await consumido(alguien(), id);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

describe('porcentajes', () => {
  it('que no suman 100, y con un cargo bueno al lado: 400 y nada guardado', () =>
    sinAnotar(async () => {
      for (const partes of [[99], [0], [50, 49], [50, 51], [100, 100], [0, 0, 0, 0, 0]]) {
        niega(await repartir(alguien(), id, 0, [agua, ...partes]), 400, INVALIDO);
        const mezcla = await repartir(alguien(), id, 0, [null, 0, 100], [agua, ...partes]);
        niega(mezcla, 400, INVALIDO);
      }
    }));

  it('negativos, decimales, textos, nulos, seis cuentas o enormes: 400', () =>
    sinAnotar(async () => {
      for (const porcentajes of [
        ...[[-1, 101], [150, -50], [33.3, 66.7], [100.5, -0.5], [1e21], [1e308, 1]],
        ...[['100'], ['50', '50'], [null, 100], [true, 99], [[100]], [{ valueOf: 100 }]],
        ...[[], [20, 20, 20, 20, 10, 10], [100, 0, 0, 0, 0, 0], '100', 100, null, { 0: 100 }],
        Array.from({ length: 5000 }, () => 0),
      ]) {
        const cuerpo = { versionVista: 0, cargos: [{ consumoId: agua, porcentajes }] };
        const muestra = JSON.stringify(porcentajes).slice(0, 40);
        sinFuga(await enviar(alguien(), id, cuerpo), 400, muestra);
      }
      for (const texto of ['NaN', 'Infinity', '0x64', '1e400', '+100', '100,', '1e-1']) {
        const cargos = `[{"consumoId":null,"porcentajes":[${texto}]}]`;
        sinFuga(await crudo(`{"versionVista":0,"cargos":${cargos}}`), 400, texto);
      }
    }));

  it('1e2, 100.0 y -0 son enteros de verdad: valen 100 y 0, no otra cosa', async () => {
    const de = (partes: string, version: number) =>
      crudo(`{"versionVista":${version},"cargos":[{"consumoId":null,"porcentajes":[${partes}]}]}`);
    const una = await de('-0,1e2', 0);
    sinFuga(una, 200, '1e2');
    expect(una.json?.repartoHospedaje).toEqual([0, 100]);
    cuadra(una);
    const otra = await de('100.0,-0', 1);
    sinFuga(otra, 200, '100.0');
    expect(otra.json?.repartoHospedaje).toEqual([100]);
    // Como número: un id o una fecha pueden traer «-0» en medio.
    expect(otra.texto).not.toMatch(/[[:,]-0/);
    expect(await guardados(id)).toEqual([2, 2, 2]);
  });
});

describe('versión y forma', () => {
  it('una versión vieja o que no existe todavía: 409; rara o enorme: 400', () =>
    sinAnotar(async () => {
      for (const v of [0, 1, 3, 199, 200])
        niega(await repartir(alguien(), id, v, [null, 0, 100]), 409, 'folio.reparto_cambio');
      for (const v of [-1, 201, 32768, 2 ** 53, 1e308, 1.5, '2', null, undefined, [2], true])
        sinFuga(await enviar(alguien(), id, reparto(v, [null, 0, 100])), 400, String(v));
    }));

  it('cargos repetidos (también en mayúsculas), ninguno o de más, y campos que sobran', () =>
    sinAnotar(async () => {
      for (const cargos of [
        [
          [agua, 0, 100],
          [agua, 0, 100],
        ],
        [
          [agua, 0, 100],
          [agua.toUpperCase(), 100],
        ],
        [
          [null, 0, 100],
          [null, 100],
        ],
      ] as Cargo[][])
        niega(await repartir(alguien(), id, 2, ...cargos), 400, INVALIDO);
      const bueno = reparto(2, [null, 0, 100]);
      const deMas = Array.from({ length: 402 }, (): Cargo => [randomUUID(), 0, 100]);
      for (const cuerpo of [
        ...[reparto(2), reparto(2, ...deMas), { ...bueno, cargos: {} }, [bueno], null, 'x'],
        ...['empresaId', 'sedeId', 'version', 'saldo'].map((c) => ({ ...bueno, [c]: 1 })),
        ...['monto', 'cuenta', 'registradoEn'].map((c) => ({
          versionVista: 2,
          cargos: [{ ...bueno.cargos[0], [c]: 1 }],
        })),
        ...['x', '', 0, {}, `${agua}'--`, `{${agua}}`].map((consumoId) => ({
          versionVista: 2,
          cargos: [{ consumoId, porcentajes: [0, 100] }],
        })),
        { versionVista: 2, cargos: [{ porcentajes: [0, 100] }] },
      ])
        sinFuga(await enviar(alguien(), id, cuerpo), 400, JSON.stringify(cuerpo).slice(0, 60));
    }));

  it('JSON roto, enorme o que contamina el prototipo: 4xx y nada cambia', () =>
    sinAnotar(async () => {
      const cargos = '[{"consumoId":null,"porcentajes":[0,100]}]';
      const casos: [string, number][] = [
        ['{"versionVista":2,"cargos":', 400],
        [`{"versionVista":2,"cargos":[${'['.repeat(20_000)}`, 400],
        [`{"versionVista":2,"cargos":${cargos},"x":"${'x'.repeat(2_000_000)}"}`, 413],
        [`{"versionVista":2,"cargos":${cargos},"__proto__":{"autoriza":true}}`, 400],
        [`{"versionVista":2,"cargos":${cargos},"constructor":{"prototype":{"a":1}}}`, 400],
        [
          '{"versionVista":2,"cargos":[{"__proto__":{"consumoId":null,"porcentajes":[0,100]}}]}',
          400,
        ],
        ['{"__proto__":{"versionVista":2},"cargos":[]}', 400],
      ];
      for (const [texto, estado] of casos) sinFuga(await crudo(texto), estado, texto.slice(0, 70));
    }));
});

it('una cuenta con mucho que mover: 100 cargos caben, y los 401 que admite el contrato también', async () => {
  for (const cuantos of [100, 400]) {
    const llena = await desdeHoy(alguien(), tipoId);
    await rellenarFolio(llena, 'consumo', cuantos);
    const { movimientos } = (await ver(alguien(), llena)).json as { movimientos: { id: string }[] };
    const cargos = movimientos.map((m): Cargo => [m.id, 0, 100]);
    const r = await repartida(alguien(), llena, 0, [null, 34, 33, 33], ...cargos);
    expect(r.json?.saldo).toBe(`${240_000 + cuantos}.00`);
    expect(await guardados(llena)).toEqual([1, cuantos + 1, 1]);
  }
});

it('pagar a una cuenta que no existe o rara: 400; a una vacía o a la 5: 409', () =>
  sinAnotar(async () => {
    const uno = { monto: '1.00', saldoVisto: '245000.00' };
    for (const cuenta of [0, -1, 6, 1.5, 1e21, '1', null, true, [1], {}])
      sinFuga(await pagar(alguien(), id, pago({ ...uno, cuenta })), 400, JSON.stringify(cuenta));
    for (const cuenta of [2, 5]) {
      niega(await pagar(alguien(), id, pago({ ...uno, cuenta })), 409, 'folio.saldo_cambio');
      const enCero = pago({ cuenta, monto: '1.00', saldoVisto: '0.00' });
      sinFuga(await pagar(alguien(), id, enCero), 400, 'saldo visto en cero');
    }
    sinFuga(await cargar(alguien(), id, consumo({ cuenta: 2 })), 400, 'consumo con cuenta');
  }));

it('nada de esto dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|repartos_folio/));
