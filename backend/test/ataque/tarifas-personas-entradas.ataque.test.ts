import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import {
  conPrecios,
  fotoTarifas,
  FUGA_TARIFAS,
  type Peticion,
  rechazados,
  type TarifaSembrada,
  TARIFAS,
} from './apoyo-tarifas';
import {
  fila,
  FUGA_PERSONAS,
  leidoDe,
  limpia,
  SEGUN,
  sembrarPorPersonas,
} from './apoyo-tarifas-personas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Esquemas por personas hostiles o contradictorios (#194): 400 limpio, nada escrito y nunca un 500. */
const { hotelA, hotelB } = inject('entorno');
const letra = (...puntos: number[]) => String.fromCodePoint(...puntos);
let llamar: Llamar;
let mia: TarifaSembrada;
let marca = 0;

usarIpsDesde(62);
beforeAll(async () => {
  await restaurarHoteles();
  marca = registroDesde().length;
  llamar = await como('administrador');
  mia = await sembrarPorPersonas(llamar);
});
afterAll(restaurarHoteles);

const con = (esquema: unknown, precio: unknown = '120000'): Peticion[] =>
  conPrecios(mia, [fila(mia.tipoId, precio, esquema)]);
const adicional = (cambios: Record<string, unknown>) => ({
  una: null,
  adicional: { ...SEGUN.adicional, ...cambios },
});

describe('por personas: montos y cantidades', () => {
  it('una y adicional: número, exponente, NaN, negativo, centavos, unicode o enorme: 400', async () => {
    const montos: unknown[] = [
      ...['', ' ', '0', '-0', '999', '999.99', '-90000', '+90000', '90000.5', '90000,01'],
      ...['90.000', '9e4', 'NaN', 'Infinity', '-Infinity', '0x15F90', 'null', "90000'--"],
      ...['100000001', '100000000.01', '9'.repeat(20), '9'.repeat(21), '9'.repeat(60_000)],
      letra(0xff19, 0xff10, 0xff10, 0xff10, 0xff10),
      letra(0x669, 0x660, 0x660, 0x660, 0x660),
      `90000${letra(0)}`,
      `90${letra(0x200b)}000`,
      ...[90000, 0.1, 1e21, true, [], ['90000'], {}, { centavos: '1' }],
    ];
    await rechazados(montos.flatMap((m) => con({ ...SEGUN, una: m })));
    await rechazados([...montos, null].flatMap((m) => con(adicional({ precio: m }))));
  });

  it('incluidas: fuera de 1 a 19, fracción, texto u otro tipo: 400', async () => {
    const cuantas: unknown[] = [
      ...[0, -1, 20, 21, 255, 32_768, 65_538, 2 ** 31, 2 ** 53, 1e21, 1e308, -1e308],
      ...[0.5, 1.5, 18.999, 2.0000000001, Number.MIN_VALUE],
      ...['2', '', 'NaN', letra(0x662), null, true, [], [2], {}, { valueOf: 2 }],
    ];
    await rechazados(cuantas.flatMap((n) => con(adicional({ incluidas: n }))));
  });

  it('los límites exactos entran y se leen igual, como texto', async () => {
    for (const [precio, esquema, leido] of [
      ['1001', { una: '1000', adicional: null }, { una: '1000.00', adicional: null }],
      [
        '100000000',
        { una: '99999999,00', adicional: { incluidas: 19, precio: '100000000' } },
        { una: '99999999.00', adicional: { incluidas: 19, precio: '100000000.00' } },
      ],
      [
        '1000',
        { una: null, adicional: { incluidas: 1, precio: '1000' } },
        { una: null, adicional: { incluidas: 1, precio: '1000.00' } },
      ],
    ] as const) {
      const precios = [fila(mia.tipoId, precio, esquema)];
      limpia(await llamar('PATCH', TARIFAS, { precios }), 200, precio);
      const { base } = await leidoDe(llamar, mia);
      expect(base).toEqual({ tipoId: mia.tipoId, precio: `${precio}.00`, porPersonas: leido });
    }
  });
});

describe('por personas: forma y contradicciones', () => {
  it('esquema de otro tipo, a medias, vacío o con campos de más en cada nivel: 400', async () => {
    const extras: Record<string, unknown>[] = [
      { empresaId: hotelB.empresaId },
      { sedeId: hotelA.sedeSinRol },
      { precio_una: '1000' },
      { capacidad: 20 },
      { constructor: { prototype: { una: '1' } } },
    ];
    await rechazados(
      [
        ...['fijo', '', 0, 1, true, false, [], [SEGUN], {}, 'null'],
        ...[{ una: '90000' }, { adicional: null }, { una: null, adicional: null }],
        ...[
          { una: null, adicional: {} },
          { una: null, adicional: [] },
        ],
        ...[{ incluidas: 2 }, { precio: '40000' }].map((a) => ({ una: null, adicional: a })),
        ...extras.flatMap((e) => [{ ...SEGUN, ...e }, adicional(e)]),
        { ...SEGUN, precio: '1000' },
        adicional({ una: '1000' }),
      ].flatMap((esquema) => con(esquema)),
    );
  });

  it('una igual o mayor, repetida con una incluida, o quitar el precio con esquema: 400', async () => {
    const soloUna = (una: string) => ({ una, adicional: null });
    const casos: [Peticion[], string, string][] = [
      [con(soloUna('120000')), 'tarifa.una_no_menor', 'una'],
      [con(soloUna('120000,00')), 'tarifa.una_no_menor', 'una'],
      [con(soloUna('100000000')), 'tarifa.una_no_menor', 'una'],
      [con({ ...SEGUN, adicional: { incluidas: 1, precio: '40000' } }), 'tarifa.una_repetida', ''],
      [con({ una: null, adicional: null }), 'tarifa.personas_vacias', ''],
      [con(SEGUN, 'NaN'), 'tarifa.precio_invalido', 'precio'],
    ];
    for (const [peticiones, esperado, campo] of casos) {
      for (const p of peticiones) {
        const r = await llamar(...p);
        limpia(r, 400, JSON.stringify(p));
        expect(codigo(r)).toBe(esperado);
        expect(Object.keys(r.json?.campos as object).join()).toContain(campo);
      }
    }
    await rechazados([...casos.flatMap(([p]) => p), ...con(SEGUN, null)]);
  });

  it('claves __proto__, JSON con NaN, infinito o duplicados: nada se cuela', async () => {
    const antes = await fotoTarifas(hotelA.empresaId);
    const cabeceras = {
      Authorization: `Bearer ${await tokenDe('administrador')}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    const cuerpo = (esquema: string) =>
      `{"precios":[{"tipoId":"${mia.tipoId}","precio":"120000","porPersonas":${esquema}}]}`;
    const buena = '"adicional":{"incluidas":2,"precio":"40000"}';
    for (const esquema of [
      `{"una":null,${buena},"__proto__":{"una":"1000"}}`,
      `{"__proto__":{"una":"90000",${buena}}}`,
      '{"una":null,"adicional":{"incluidas":2,"__proto__":{"precio":"40000"}}}',
      '{"una":null,"adicional":{"incluidas":1e999,"precio":"40000"}}',
      '{"una":null,"adicional":{"incluidas":-1e999,"precio":"40000"}}',
      '{"una":null,"adicional":{"incluidas":-0,"precio":"40000"}}',
      '{"una":null,"adicional":{"incluidas":NaN,"precio":"40000"}}',
      `{"una":"90000","una":"-1",${buena}}`,
      '['.repeat(20_000),
      `${'{"una":'.repeat(5000)}null${'}'.repeat(5000)}`,
    ]) {
      const opciones = { crudo: cuerpo(esquema), cabeceras, desde: ipNueva() };
      limpia(await pedir('PATCH', TARIFAS, opciones), 400, esquema.slice(0, 100));
    }
    expect(await fotoTarifas(hotelA.empresaId)).toEqual(antes);
  });

  it('cincuenta esquemas malos se marcan sin eco; el registro no guarda nada interno', async () => {
    const malo = { una: '<script>', adicional: { incluidas: 99, precio: 'DROP TABLE' } };
    const precios = Array.from({ length: 50 }, (_, i) =>
      fila(mia.tipoId.slice(0, -2) + String(i + 10), '120000', malo),
    );
    const r = await llamar('PATCH', TARIFAS, { precios });
    limpia(r, 400, 'cincuenta');
    expect(r.texto).not.toMatch(/<script>|DROP TABLE/);
    expect(r.texto.length).toBeLessThan(20_000);
    const registro = registroDesde(marca);
    for (const fuga of [FUGA, FUGA_TARIFAS, FUGA_PERSONAS, /"stack"|<script>|DROP TABLE/]) {
      expect(registro).not.toMatch(fuga);
    }
  });
});
