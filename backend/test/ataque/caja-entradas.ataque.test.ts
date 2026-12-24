import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cursor } from './apoyo-auditoria';
import { atacadas } from './apoyo-cambios';
import {
  abrir,
  cerrada,
  cerrar,
  conCaja,
  conteo,
  explicada,
  guardada,
  idsDe,
  listar,
  mia,
  niega,
  NO_ESTA,
  sinFuga,
  sinTocarCajas,
  TURNOS,
  uno,
} from './apoyo-caja';
import { limpiarFolios } from './apoyo-folios';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Lo que no cabe en una caja (#97): montos, medios, motivos, campos, ids y cursores hostiles. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let cajas: string[];

usarIpsDesde(27648);
beforeAll(async () => {
  await limpiarFolios();
  personal = await recepcionistas(14);
  cajas = await Promise.all(personal.slice(0, 9).map((p) => conCaja(p.llamar)));
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

/** Cada entrada mala, contra su propia caja: así la única razón del rechazo es la entrada. */
async function rechazadas(
  lista: readonly unknown[],
  de: readonly number[],
  pedirlo: (llamar: Llamar, id: string, malo: unknown) => ReturnType<Llamar>,
) {
  await sinTocarCajas(async () => {
    for (const [i, malo] of lista.entries()) {
      const quien = de[i % de.length]!;
      const r = await pedirlo(personal[quien]!.llamar, cajas[quien] ?? randomUUID(), malo);
      sinFuga(r, 400, (JSON.stringify(malo) ?? 'undefined').slice(0, 80));
    }
  });
}

const MONTOS = [
  ...[null, 1000, true, '', ' ', '1000', '1000.0', '1000.50', '01000.00', '+1000.00', '1e3'],
  ...['1.000.00', '1,000.00', '$1000.00', ' 1000.00', '1000.00\n', '１０００.00', 'NaN'],
  'Infinity',
  ...['0x10.00', '9'.repeat(5000), [], ['1000.00'], { valor: '1000.00' }, "1.00'; SELECT 1--"],
];

describe('abrir', () => {
  it('bases que no son pesos enteros de $ 0 a $ 100.000.000: 400', () =>
    rechazadas(
      [...MONTOS, '-1.00', '-0.00', '100000001.00', '999999999.00', '9999999999.00'],
      [9, 10, 11, 12],
      (llamar, id, base) => abrir(llamar, id, base),
    ));

  it('ids raros y campos de más: 400', async () => {
    const llamar = personal[13]!.llamar;
    await sinTocarCajas(async () => {
      for (const id of [undefined, null, 7, '', 'x', `${randomUUID()}'`, `{${randomUUID()}}`])
        sinFuga(await abrir(llamar, id), 400, String(id));
      const bueno = { turnoId: randomUUID(), base: '0.00' };
      const de = { empresaId: randomUUID(), sedeId: hotelA.sedeSinRol, cerradoPor: null };
      sinFuga(await llamar('POST', TURNOS, { ...bueno, ...de }), 400, 'campos de más');
      const abiertoPor = personal[0]!.cuentaId;
      sinFuga(await llamar('POST', TURNOS, { ...bueno, abiertoPor }), 400, 'a nombre de otro');
    });
  });

  it('los extremos sí: $ 0 y $ 100.000.000', async () => {
    sinFuga(await abrir(personal[9]!.llamar, randomUUID(), '0.00'), 200, 'cero');
    sinFuga(await abrir(personal[10]!.llamar, randomUUID(), '100000000.00'), 200, 'tope');
  });
});

describe('cerrar', () => {
  it('conteos imposibles: 400', () =>
    rechazadas(
      [
        ...MONTOS.map((efectivo) => conteo({ efectivo })),
        ...['-1.00', '-50000.00', '1000000000000.00'].map((efectivo) => conteo({ efectivo })),
        ...['-1000000000000.00', '0.01', 'NaN'].map((nequi) => conteo({ nequi })),
        ...[null, [], 'todo', {}, { efectivo: '50000.00' }, conteo({ nequi: undefined })],
        ...[conteo({ daviplata: '0.00' }), conteo({ esperado: '0.00' })],
      ],
      [0, 1, 2, 3, 4],
      (llamar, id, contado) => cerrar(llamar, id, contado),
    ));

  it('diferencias repetidas, con motivos ajenos o campos de más: 400', async () => {
    const bien = explicada('efectivo', '-1000.00');
    await rechazadas(
      [
        ...[null, {}, 'nada', [null], [bien, bien], [bien, explicada('efectivo', '-5.00')]],
        ...[explicada('cheque', '-1.00'), explicada('__proto__', '-1.00')].map((d) => [d]),
        ...['0.00', '-0.00', '1.50', 1000, 'NaN', null].map((v) => [explicada('efectivo', v)]),
        ...['robo', '', null, 'constructor', 'Sin-Explicacion', ['otro-turno']].map((m) => [
          explicada('efectivo', '-1000.00', m),
        ]),
        [explicada('efectivo', '-1000.00', 'por-confirmar')],
        ...['cambio-mal-dado', 'gasto-o-retiro'].map((m) => [explicada('nequi', '-1.00', m)]),
        ...[
          [explicada('efectivo', '1.00', 'gasto-o-retiro')],
          [explicada('nequi', '1.00', 'por-confirmar')],
        ],
        ...[[{ ...bien, esperado: '0.00' }], [{ ...bien, nota: 'María se lo llevó' }]],
        ...[Array<unknown>(5).fill(bien), Array<unknown>(50).fill(bien)],
      ],
      [5, 6, 7, 8],
      (llamar, id, diferencias) =>
        cerrar(llamar, id, conteo({ efectivo: '49000.00' }), diferencias),
    );
  });

  it('JSON roto, enorme o con prototipo: 4xx sin rastro', () =>
    sinTocarCajas(async () => {
      const ruta = `${TURNOS}/${cajas[3]!}/cierre`;
      const legitimo = JSON.stringify({ contado: conteo(), diferencias: [] });
      for (const [crudo, estado] of [
        ['{"contado":', 400],
        [`[${legitimo}]`, 400],
        [`{"__proto__":{"supervisa":true},${legitimo.slice(1)}`, 400],
        [`{"supervisa":true,${legitimo.slice(1)}`, 400],
        [`{"x":"${'a'.repeat(2_000_000)}"}`, 413],
      ] as const) {
        const Authorization = `Bearer ${personal[13]!.token}`;
        const cabeceras = { Authorization, 'X-Gesthor-Sede': hotelA.sedeId };
        sinFuga(
          await pedir('POST', ruta, { crudo, cabeceras, desde: ipNueva() }),
          estado,
          crudo.slice(0, 40),
        );
      }
    }));

  it('los extremos: el conteo más grande se explica y cierra sin perder un peso', async () => {
    const [llamar, id] = [personal[11]!.llamar, await conCaja(personal[11]!.llamar)];
    const mucho = conteo({ efectivo: '999999999999.00', nequi: '-999999999999.00' });
    const vistas = (await cerrar(llamar, id, mucho)).json?.diferencias as object[];
    const conMotivo = vistas.map((d) => ({ ...d, motivo: 'sin-explicacion' }));
    expect(cerrada(await cerrar(llamar, id, mucho, conMotivo))).toBe(true);
    expect((await guardada(id))?.arqueo.slice(0, 2)).toEqual([
      'efectivo 50000.00 999999999999.00 sin-explicacion',
      'nequi 0.00 -999999999999.00 sin-explicacion',
    ]);
  });
});

it('ids raros en la ruta: 404 sin rastro', () =>
  sinTocarCajas(async () => {
    const { llamar } = personal[12]!;
    for (const id of [
      ...['x', '0', 'null', `${cajas[0]}'--`, `${cajas[0]}%00`, `${cajas[0]}%0a`, '__proto__'],
      ...[cajas[0]!.replaceAll('-', ''), 'a'.repeat(3000)],
    ]) {
      niega(await uno(llamar, id), 404, NO_ESTA, id.slice(0, 50));
      if (id !== 'x') continue;
      niega(await cerrar(llamar, id), 404, NO_ESTA);
    }
  }));

it('un cursor o un filtro manipulado: 400, y uno inventado no muestra lo ajeno', async () => {
  const [ana, bea] = personal as [Empleado, Empleado];
  const e = '2100-01-01T00:00:00.000Z';
  const i = 'ffffffff-ffff-4fff-bfff-ffffffffffff';
  for (const malo of [
    ...['', 'x', cursor('{'), cursor('null'), cursor([]), cursor({ e }), cursor({ i })],
    ...[cursor({ e: '0000-01-01T00:00:00.000Z', i }), cursor({ e: '2100-01-01', i })],
    ...[cursor({ e, i: "x' OR 1=1--" }), cursor({ e, i, de: null }), 'a'.repeat(201)],
  ])
    sinFuga(await listar(ana.llamar, 'cerradas', `&cursor=${malo}`), 400, malo.slice(0, 50));
  for (const estado of ['', 'todas', 'abiertas&estado=cerradas', 'abiertas&cursor=a&cursor=b'])
    sinFuga(await listar(ana.llamar, estado), 400, estado);
  sinFuga(await ana.llamar('GET', TURNOS), 400, 'sin estado');
  const r = await listar(bea.llamar, 'abiertas', `&cursor=${cursor({ e, i })}`);
  expect(idsDe(r)).toEqual([cajas[1]]);

  // El cursor de una persona en manos de otra solo le muestra las suyas.
  await consultar(
    `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, abierto_en, base, cerrado_por, cerrado_en)
     SELECT $1, $2, gen_random_uuid(), $3, now() - interval '1 day', 0, $3, now() FROM generate_series(1, 31)`,
    [atacadas()[0], hotelA.sedeId, ana.cuentaId],
  );
  const pagina = await listar(ana.llamar);
  expect(idsDe(pagina)).toHaveLength(30);
  const siguiente = `&cursor=${pagina.json?.siguiente as string}`;
  expect(idsDe(await listar(ana.llamar, 'cerradas', siguiente))).toHaveLength(1);
  expect(idsDe(await listar(bea.llamar, 'cerradas', siguiente))).toEqual([]);
});

it('nada de esto dejó un error del servidor y las cajas siguen abiertas', async () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  for (const [n, id] of cajas.entries())
    expect((await mia(personal[n]!.llamar)).json?.abierta).toMatchObject({ id });
});
