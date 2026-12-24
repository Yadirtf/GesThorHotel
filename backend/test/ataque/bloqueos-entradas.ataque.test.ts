import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  apartado,
  apartar,
  BLOQUEOS,
  FUGA_BLOQUEOS,
  pedidoBloqueo,
  plazo,
  rutaLiberar,
  rutaPlazo,
  sinFuga,
  sinTocar,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { porTurnos } from './apoyo-grupos';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import { letra } from './apoyo-huespedes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos hostiles al apartar o prorrogar (#93): nunca un 500, una traza ni algo apartado. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let tipo: TipoSembrado;
let bloqueoId: string;
const quien = porTurnos(() => personal);

usarIpsDesde(12800);
beforeAll(async () => {
  await limpiar();
  tipo = await enVenta(await como('dueno'), 10);
  personal = await recepcionistas(16);
  bloqueoId = (await apartado(quien(), tipo.tipoId)).p.bloqueoId;
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const cada = (cambios: readonly Record<string, unknown>[], estado = 400) =>
  sinTocar(async () => {
    for (const cambio of cambios) {
      const r = await apartar(quien(), pedidoBloqueo(tipo.tipoId, 1, cambio));
      sinFuga(r, estado, JSON.stringify(cambio).slice(0, 100));
    }
  });
const RARAS = [
  ...['', 'infinity', 'now', '2027-02-30', '2027-13-01', '0000-00-00', '-0001-01-01', 20270101],
  ...[
    `2027-01-0${letra(0)}`,
    `${letra(0x202e)}2027-01-01`,
    letra(0xd800),
    null,
    {},
    ['2027-01-01'],
  ],
  ...['+275760-09-13', '10000-01-01', '2027-01-01T00:00:00Z', "2027-01-01'--", '٢٠٢٧-٠١-٠١'],
  ...[1e308, true, '9'.repeat(50_000)],
];

describe('fechas', () => {
  it('imposibles en la entrada, la salida o el plazo: 400', () =>
    cada(RARAS.flatMap((f) => [{ entrada: f }, { salida: f }, { hasta: f }])));

  it('al revés, iguales, pasadas, lejanas o con el plazo fuera: 400', () =>
    cada([
      { entrada: dia(12), salida: dia(10) },
      { salida: dia(10) },
      { entrada: dia(-2), salida: dia(1), hasta: dia(0) },
      { entrada: dia(-1), salida: dia(1), hasta: dia(-1) },
      { entrada: dia(731), salida: dia(732) },
      { entrada: '9999-12-30', salida: '9999-12-31' },
      { hasta: dia(11) },
      { hasta: dia(-1) },
      { hasta: '9999-12-31' },
    ]));

  it('al prorrogar, en la nueva o en la que se veía: 400 o 409, y no cambia', () =>
    sinTocar(async () => {
      for (const f of RARAS) {
        const muestra = String(JSON.stringify(f)).slice(0, 60);
        sinFuga(await plazo(quien(), bloqueoId, f), 400, `hasta ${muestra}`);
        // La que se veía solo se compara: escrita como sea, nunca coincide.
        const vista = await plazo(quien(), bloqueoId, dia(3), f);
        expect([400, 409], `vista ${muestra} ${vista.estado}`).toContain(vista.estado);
        sinFuga(vista, vista.estado, `vista ${muestra}`);
      }
      for (const extra of [{ soltado: false }, { entrada: dia(20) }, { empresaId: 'x' }]) {
        const cuerpo = { hasta: dia(3), hastaVista: dia(5), ...extra };
        const muestra = JSON.stringify(extra);
        sinFuga(await quien()('PUT', rutaPlazo(bloqueoId), cuerpo), 400, muestra);
      }
    }));
});

describe('habitaciones, ids y campos de más', () => {
  it('cantidades y listas imposibles: 400', () => {
    const una = { tipoId: tipo.tipoId, cuantas: 1 };
    return cada([
      ...[0, -1, 51, 1.5, 2 ** 53, 1e308, '1', null, [1]].map((cuantas) => ({
        habitaciones: [{ ...una, cuantas }],
      })),
      ...[[], null, 'x', 7, {}, { length: 1, 0: una }, [null], [[una]]].map((l) => ({
        habitaciones: l,
      })),
      { habitaciones: [una, una] },
      { habitaciones: [una, { ...una, tipoId: tipo.tipoId.toUpperCase() }] },
      { habitaciones: Array.from({ length: 500 }, () => ({ ...una, tipoId: randomUUID() })) },
      { habitaciones: [{ ...una, habitacionId: tipo.ids[0] }] },
      { habitaciones: [{ ...una, tipoId: `${tipo.tipoId}'--` }] },
    ]);
  });

  it('ids raros y lo que decide el servidor: 400', () =>
    cada([
      ...['x', null, 7, '', [bloqueoId], undefined].flatMap((id) => [
        { bloqueoId: id },
        { grupoId: id },
      ]),
      ...['x', 7, '', {}].map((responsableId) => ({ responsableId })),
      { empresaId: hotelB.empresaId },
      { sedeId: hotelA.sedeSinRol },
      { soltado: false },
      { numero: 1 },
      { total: '1000.00' },
      { nombre: 'Matrimonio Pérez' },
      { constructor: {} },
    ]));

  it('un responsable inventado: 409, sin apartar ni abrir el grupo', () =>
    cada([{ responsableId: randomUUID() }], 409));
});

it('JSON roto, enorme, anidado, de otro tipo o con __proto__: 4xx y no aparta', async () => {
  const bien = JSON.stringify(pedidoBloqueo(tipo.tipoId));
  const sinHasta = JSON.stringify(pedidoBloqueo(tipo.tipoId, 1, { hasta: undefined }));
  const casos: [string, string?][] = [
    ...['{', 'null', '[]', '', `[${bien}]`, '['.repeat(20_000)].map((c): [string] => [c]),
    [`${bien.slice(0, -1)},"x":"${'a'.repeat(2_000_000)}"}`],
    [`{"__proto__":{"hasta":"${dia(5)}"},${sinHasta.slice(1)}`],
    [bien, 'text/plain'],
  ];
  await sinTocar(async () => {
    for (const [i, [crudo, contenido = 'application/json']] of casos.entries()) {
      const r = await pedir('POST', BLOQUEOS, {
        ...{ crudo, desde: ipNueva() },
        cabeceras: {
          ...{ Authorization: `Bearer ${personal[i % 16]?.token}`, 'Content-Type': contenido },
          'X-Gesthor-Sede': hotelA.sedeId,
        },
      });
      expect([400, 413, 415], crudo.slice(0, 40)).toContain(r.estado);
      expect(r.texto).not.toMatch(FUGA);
    }
  });
});

it('ids raros en la ruta: 400 o 404 y nunca llegan a la base', () =>
  sinTocar(async () => {
    for (const raro of [
      'x',
      '%00',
      '%ff',
      '__proto__',
      '%F0%9F%8F%A8',
      'a'.repeat(5_000),
      '%2e%2e',
    ])
      for (const r of [
        await quien()('POST', rutaLiberar(raro)),
        await quien()('PUT', rutaPlazo(raro), { hasta: dia(3), hastaVista: dia(5) }),
      ]) {
        expect([400, 404], raro.slice(0, 20)).toContain(r.estado);
        expect(r.texto).not.toMatch(FUGA);
      }
  }));

it('el registro no guarda lo enviado ni un error del servidor', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FUGA);
  expect(registro).not.toMatch(FUGA_BLOQUEOS);
  expect(registro).not.toMatch(/"level":(50|60)|Matrimonio/);
});
