import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  crear,
  GRUPOS,
  habitaciones,
  pedidoGrupo,
  porTurnos,
  reservasDe,
  sinFuga,
  sinVender,
  vendido,
  venta,
} from './apoyo-grupos';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos hostiles al vender un grupo o agregarle (#93): nunca un 500, una traza ni una venta. */
const { hotelA, hotelB } = inject('entorno');
const letra = (...puntos: number[]) => String.fromCodePoint(...puntos);
const marca = registroDesde().length;
let personal: Empleado[];
let tipo: TipoSembrado;
let grupoId: string;
const quien = porTurnos(() => personal);

usarIpsDesde(10240);
beforeAll(async () => {
  await restaurarHoteles();
  tipo = await enVenta(await como('dueno'), 30);
  personal = await recepcionistas(28);
  grupoId = (await vendido(quien(), tipo.tipoId)).p.grupoId;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** El cambio en las dos rutas que venden, con todo lo demás bien. */
async function enLasDos(cambio: Record<string, unknown>, estado = 400): Promise<void> {
  const lista = habitaciones(tipo.tipoId, 2);
  const muestra = JSON.stringify(cambio).slice(0, 100);
  const nuevo = await crear(quien(), pedidoGrupo(lista, cambio));
  sinFuga(nuevo, estado, `crear ${muestra}`);
  const mas = await quien()('POST', reservasDe(grupoId), venta(lista, cambio));
  sinFuga(mas, estado, `agregar ${muestra}`);
}
const cada = (cambios: readonly Record<string, unknown>[], estado?: number) =>
  sinVender(async () => {
    for (const cambio of cambios) await enLasDos(cambio, estado);
  });

describe('las habitaciones', () => {
  it('ninguna, 21, miles, repetidas o que no son una lista: 400', async () => {
    const [una] = habitaciones(tipo.tipoId, 1);
    const alta = { ...una, reservaId: una!.reservaId.toUpperCase() };
    const muchas = (n: number) => ({
      habitaciones: habitaciones(tipo.tipoId, n),
      totalVisto: `${240_000 * n}.00`,
    });
    await cada([
      { habitaciones: [] },
      muchas(21),
      { habitaciones: Array.from({ length: 500 }, () => una) },
      { habitaciones: [una, una] },
      { habitaciones: [una, alta] },
      ...[null, 'x', 7, {}, { length: 2, 0: una, 1: una }, [una, null], [una, []], [[una]]].map(
        (lista) => ({ habitaciones: lista }),
      ),
    ]);
    await sinVender(async () =>
      sinFuga(await crear(quien(), pedidoGrupo([una])), 400, 'grupo de una'),
    );
  });

  it('personas, ids y campos de más en una de ellas: 400', () => {
    const [buena, mala] = habitaciones(tipo.tipoId, 2);
    return cada(
      [
        ...[0, -1, 21, 1.5, 2 ** 53, 1e308, '2', null].map((personas) => ({ personas })),
        ...['x', null, '', `${tipo.tipoId}'--`, [tipo.tipoId]].map((tipoId) => ({ tipoId })),
        ...['x', null, 7].map((reservaId) => ({ reservaId })),
        { habitacionId: tipo.ids[0] },
        { huespedId: null },
        { precio: '1000.00' },
        { grupoId: randomUUID() },
      ].map((cambio) => ({ habitaciones: [buena, { ...mala, ...cambio }] })),
    );
  });
});

describe('fechas, dinero e ids', () => {
  it('fechas imposibles, al revés, pasadas o lejanas: 400', () =>
    cada([
      ...['', 'infinity', '2027-02-30', '0000-00-00', `2027-01-0${letra(0)}`, 20270101, null].map(
        (entrada) => ({ entrada }),
      ),
      { entrada: dia(12), salida: dia(10) },
      { entrada: dia(10), salida: dia(10) },
      { entrada: dia(10), salida: dia(377) },
      { entrada: dia(-2), salida: dia(1) },
      { entrada: dia(731), salida: dia(732) },
      { entrada: '9999-12-30', salida: '9999-12-31' },
    ]));

  it('el total como número, negativo, con otra forma o enorme: 400', () =>
    cada(
      [
        ...[480000, 4.8e5, -1, null, ['480000.00'], '480000', '-480000.00', '4.8e5', '480000.000'],
        ...['480000.00 ', 'NaN', '480,000.00', `${'9'.repeat(17)}.00`, '9'.repeat(50_000)],
      ].map((totalVisto) => ({ totalVisto })),
    ));

  it('el máximo que cabe no revienta: 409', () =>
    cada([{ totalVisto: '9999999999999999.99' }], 409));

  it('planId raro y lo que decide el servidor o viene de más: 400', () =>
    cada([
      ...['x', 7, '', undefined].map((planId) => ({ planId })),
      { empresaId: hotelB.empresaId },
      { sedeId: hotelA.sedeSinRol },
      { numero: 1 },
      { total: '1000.00' },
      { nombre: 'Matrimonio Pérez' },
      { constructor: {} },
    ]));

  it('grupoId o responsableId raros al crear, o mandados al agregar: 400', () =>
    sinVender(async () => {
      const lista = habitaciones(tipo.tipoId, 2);
      for (const cambio of [
        ...['x', null, 7, '', [grupoId]].map((id) => ({ grupoId: id })),
        ...['x', 7, '', undefined, {}].map((id) => ({ responsableId: id })),
      ])
        sinFuga(await crear(quien(), pedidoGrupo(lista, cambio)), 400, JSON.stringify(cambio));
      for (const cambio of [{ grupoId }, { responsableId: null }])
        sinFuga(
          await quien()('POST', reservasDe(grupoId), venta(lista, cambio)),
          400,
          JSON.stringify(cambio),
        );
    }));
});

it('JSON roto, enorme, anidado, de otro tipo o con __proto__: 4xx y no vende', async () => {
  const bien = JSON.stringify(pedidoGrupo(habitaciones(tipo.tipoId, 2)));
  const sinTotal = JSON.stringify(
    pedidoGrupo(habitaciones(tipo.tipoId, 2), { totalVisto: undefined }),
  );
  const token = personal[0]!.token;
  const cabeceras = { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId };
  const casos: [string, string?][] = [
    ...['{', 'null', '[]', '', `[${bien}]`, '['.repeat(20_000)].map((c): [string] => [c]),
    [`${bien.slice(0, -1)},"x":"${'a'.repeat(2_000_000)}"}`],
    [`{"__proto__":{"totalVisto":"480000.00"},${sinTotal.slice(1)}`],
    [bien, 'text/plain'],
  ];
  await sinVender(async () => {
    for (const [crudo, tipoContenido = 'application/json'] of casos) {
      const r = await pedir('POST', GRUPOS, {
        ...{ crudo, desde: ipNueva() },
        cabeceras: { ...cabeceras, 'Content-Type': tipoContenido },
      });
      expect([400, 413, 415, 429], crudo.slice(0, 40)).toContain(r.estado);
      expect(r.texto).not.toMatch(FUGA);
    }
  });
});

it('el registro no guarda lo enviado ni un error del servidor', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FUGA);
  expect(registro).not.toMatch(/"level":(50|60)|Matrimonio/);
});
