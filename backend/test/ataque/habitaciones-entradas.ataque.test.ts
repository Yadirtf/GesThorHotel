import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  foto,
  FUGA,
  HABITACIONES,
  limpio,
  lote,
  PISOS,
  registroDesde,
  type Sembrado,
  sembrar,
  tipo,
  TIPOS,
} from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Asignación masiva y entradas hostiles en el inventario (#65): nunca un 500, ni SQL en respuesta o registro. */
const { hotelA, hotelB } = inject('entorno');
const NUL = String.fromCharCode(0);
const BIDI = String.fromCodePoint(0x202e);
const SIN_ANCHO = String.fromCodePoint(0x200b);
const ZALGO = `Zal${String.fromCodePoint(0x301).repeat(8)}go`;
const ANCHO = String.fromCodePoint(0xff11, 0xff10, 0xff11);
const SUELTO = String.fromCharCode(0xd800);
let llamar: Llamar;
let mio: Sembrado;
let marca = 0;

usarIpsDesde(180);
beforeAll(async () => {
  await restaurarHoteles();
  marca = registroDesde().length;
  llamar = await como('administrador');
  mio = await sembrar(llamar);
});
afterAll(restaurarHoteles);

/** Todo lo de `intentar` debe dar 400 limpio y dejar la base igual. */
async function rechazados(peticiones: [string, string, unknown][]): Promise<void> {
  const antes = await foto(hotelA.empresaId);
  for (const [metodo, ruta, cuerpo] of peticiones) {
    const muestra = `${metodo} ${ruta} ${JSON.stringify(cuerpo)?.slice(0, 160)}`;
    limpio(await llamar(metodo, ruta, cuerpo), 400, muestra);
  }
  expect(await foto(hotelA.empresaId)).toEqual(antes);
}
const habitacion = () => `${HABITACIONES}/${mio.habitacionId}`;
const elTipo = () => `${TIPOS}/${mio.tipoId}`;
const elPiso = () => `${PISOS}/${mio.pisoId}`;

describe('inventario: asignación masiva', () => {
  it('campos de más en cada cuerpo y en cada nivel: 400', async () => {
    const extras: Record<string, unknown>[] = [
      { sedeId: hotelA.sedeSinRol },
      { empresaId: hotelB.empresaId },
      { estado: 'inactiva' },
      { id: randomUUID() },
      { constructor: { prototype: { estado: 'inactiva' } } },
    ];
    await rechazados(
      extras.flatMap((extra): [string, string, unknown][] => {
        const base = lote(mio.tipoId, ['201']);
        const fila = { ...base.habitaciones[0], ...extra };
        const piso = { pisoId: randomUUID(), nombre: 'Dos', ...extra };
        return [
          ['POST', HABITACIONES, { ...base, ...extra }],
          ['POST', HABITACIONES, { ...base, habitaciones: [fila] }],
          ['POST', HABITACIONES, { ...base, piso }],
          ['POST', TIPOS, tipo(extra)],
          ['POST', TIPOS, tipo({ camas: { doble: 1, ...extra } })],
          ['PATCH', habitacion(), { numero: '102', ...extra }],
          ['PATCH', elTipo(), { capacidad: 3, ...extra }],
          ['PATCH', elPiso(), { nombre: 'Otro', ...extra }],
        ];
      }),
    );
  });

  it('__proto__ crudo en el cuerpo y en las camas: 400, sin contaminar lo que sigue', async () => {
    const antes = await foto(hotelA.empresaId);
    const cabeceras = {
      Authorization: `Bearer ${await tokenDe('administrador')}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    const t = JSON.stringify(tipo());
    const veneno = '"__proto__":{"estado":"inactiva","king":9}';
    for (const [metodo, ruta, crudo] of [
      ['POST', TIPOS, t.replace('{', `{${veneno},`)],
      ['POST', TIPOS, t.replace('"camas":{', `"camas":{${veneno},`)],
      ['PATCH', elTipo(), `{"camas":{${veneno}}}`],
      ['PATCH', habitacion(), `{${veneno}}`],
      ['POST', HABITACIONES, '{"tipoId":'],
      ['POST', HABITACIONES, '[]'],
      ['PATCH', elPiso(), 'null'],
    ] as const) {
      limpio(await pedir(metodo, ruta, { crudo, cabeceras, desde: ipNueva() }), 400, crudo);
    }
    const enorme = `{"nombre":"${'x'.repeat(2_000_000)}"}`;
    limpio(
      await pedir('PATCH', elPiso(), { crudo: enorme, cabeceras, desde: ipNueva() }),
      413,
      '2 MB',
    );
    expect(await foto(hotelA.empresaId)).toEqual(antes);
  });
});

describe('inventario: textos y números hostiles', () => {
  const textos = [NUL, `A${NUL}`, `A${BIDI}B`, `A${SIN_ANCHO}B`, ZALGO, `A${SUELTO}`, '', '   '];
  const tiposMalos = [null, 1, true, [], {}, ['a'], 'x'.repeat(201), 'x'.repeat(50_000)];

  it('número de habitación, nombre de piso y nombre de tipo', async () => {
    const numeros = [ANCHO, '1/2', "1'; DROP TABLE habitaciones;--", '-1', '1--2', '1\n2', '🛏'];
    const pisoCon = (nombre: unknown) =>
      lote(mio.tipoId, ['201'], { pisoId: randomUUID(), nombre });
    await rechazados([
      ...[...textos, ...tiposMalos, ...numeros].flatMap((n): [string, string, unknown][] => [
        ['POST', HABITACIONES, lote(mio.tipoId, ['201', n])],
        ['PATCH', habitacion(), { numero: n }],
      ]),
      ...[...textos, ...tiposMalos, 'a'.repeat(61), '🛏🛏'].flatMap(
        (n): [string, string, unknown][] => [
          ['POST', HABITACIONES, pisoCon(n)],
          ['PATCH', elPiso(), { nombre: n }],
          ['POST', TIPOS, tipo({ nombre: n })],
          ['PATCH', elTipo(), { nombre: n }],
        ],
      ),
    ]);
  });

  it('capacidad, camas y amenidades imposibles', async () => {
    const cuentas = [0, -1, 1.5, 21, 1e21, 2 ** 53, 32_768, '2', null, [1], true];
    const camas = [...cuentas.map((doble) => ({ doble })), {}, [], null, 'doble', { agua: 1 }];
    const todas = { sencilla: 10, doble: 10, king: 1 };
    const amenidades = [['wifi'], [null], 'vista', { 0: 'vista' }, Array(51).fill('vista'), null];
    const cambios = [
      ...cuentas.map((capacidad) => ({ capacidad })),
      ...[...camas, todas].map((c) => ({ camas: c })),
      ...amenidades.map((a) => ({ amenidades: a })),
    ];
    await rechazados(
      cambios.flatMap((c): [string, string, unknown][] => [
        ['POST', TIPOS, tipo(c)],
        ['PATCH', elTipo(), c],
      ]),
    );
  });

  it('lotes vacíos, gigantes, con ids repetidos o que solo cambian en mayúsculas', async () => {
    const [a, b] = lote(mio.tipoId, ['201', '202']).habitaciones;
    const con = (habitaciones: unknown) => ({ ...lote(mio.tipoId, []), habitaciones });
    const gigante = lote(
      mio.tipoId,
      Array.from({ length: 1000 }, (_, i) => `G${i}`),
    );
    const cuerpos = [
      con([]),
      con({ 0: a, length: 1 }),
      con([a, { ...b, habitacionId: a!.habitacionId }]),
      con([a, { ...b, habitacionId: a!.habitacionId.toUpperCase() }]),
      gigante,
      con([{ numero: '201' }]),
      con([{ ...a, habitacionId: `${a!.habitacionId} ` }]),
    ];
    await rechazados(cuerpos.map((c) => ['POST', HABITACIONES, c]));
  });

  it('en el registro de la API no quedó SQL, pila ni lo que mandó el atacante', () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(/DROP TABLE|"stack"/);
  });
});
