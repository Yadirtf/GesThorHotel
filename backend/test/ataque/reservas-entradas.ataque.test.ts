import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  buscar,
  dia,
  DISPONIBILIDAD,
  FUGA_RESERVAS,
  sinFuga,
  type TipoSembrado,
} from './apoyo-disponibilidad';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import {
  choque,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
} from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Cuerpos hostiles al reservar (#80): el dinero, las fechas, las personas y la forma. Nunca un 500 ni una venta. */
const { hotelA, hotelB } = inject('entorno');
const letra = (...puntos: number[]) => String.fromCodePoint(...puntos);
const marca = registroDesde().length;
let tipo: TipoSembrado;
let personal: Empleado[];
let turno = 0;

usarIpsDesde(40);
beforeAll(async () => {
  await restaurarHoteles();
  tipo = await enVenta(await como('dueno'), 2);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** Reparte los intentos entre las cuentas: cada una puede 20 por minuto. */
const intentar = (cuerpo: unknown): Promise<Respuesta> =>
  reservar(personal[(turno += 1) % personal.length]!.llamar, cuerpo);

/** Todos dan 400 marcando ese campo (o el cuerpo), sin repetir lo enviado. */
const rechazados = (campo: string, valores: readonly unknown[]) =>
  sinVender(async () => {
    for (const valor of valores) {
      const muestra = `${campo} = ${String(JSON.stringify(valor)).slice(0, 80)}`;
      const r = await intentar(pedido(tipo.tipoId, { [campo]: valor }));
      sinFuga(r, 400, muestra);
      expect(r.json?.campos, muestra).toHaveProperty([campo]);
    }
  });

describe('totalVisto', () => {
  it('un peso o un centavo menos o más, o el de otra cuenta: 409 y no vende', () =>
    sinVender(async () => {
      for (const totalVisto of [
        ...['239999.99', '240000.01', '239999.00', '240001.00', '120000.00', '0.00', '1.00'],
        ...['24000000.00', '2400.00', '9999999999999999.99', '0000000000000000.00', '0240000.00'],
      ])
        choque(
          await intentar(pedido(tipo.tipoId, { totalVisto })),
          'reserva.precio_cambio',
          totalVisto,
        );
    }));

  it('número, negativo, exponente, sin centavos, con comas, unicode o enorme: 400', () =>
    rechazados('totalVisto', [
      ...[240000, 240000.0, 2.4e5, -1, 0, true, null, [], ['240000.00'], {}, '', ' '],
      ...['240000', '-240000.00', '+240000.00', '2.4e5', '2.40e05', '240000.0', '240000.000'],
      ...['240,000.00', '240.000,00', ' 240000.00', '240000.00 ', '240000.00\n', '$240000.00'],
      ...['0x3A980.00', 'NaN', 'Infinity', 'Infinity.00', '240000.00::numeric', "240000.00'--"],
      `${'9'.repeat(17)}.00`,
      `${letra(0x662, 0x664)}0000.00`,
      `${letra(0xff12)}40000.00`,
      `240000${letra(0x66b)}00`,
      '9'.repeat(50_000),
    ]));
});

describe('personas y fechas', () => {
  it('personas fuera de rango o que no son un entero: 400', () =>
    rechazados('personas', [0, -1, 21, 1.5, 1e9, '2', '', null, true, [2], {}, 2 ** 53]));

  it('más de las que caben: 400 en su campo; menos personas no abarata a escondidas', () =>
    sinVender(async () => {
      const r = await intentar(pedido(tipo.tipoId, { personas: 3 }));
      sinFuga(r, 400, 'no caben');
      expect(r.json?.codigo).toBe('estadia.no_caben');
    }));

  it('fechas infinitas, imposibles, con hora, unicode, con SQL o de otro tipo: 400', async () => {
    const malas = [
      ...['', 'infinity', 'today', '2027-02-30', '0000-00-00', '12027-01-1', '01/02/2027'],
      ...[
        "2027-01-0'",
        ' 2027-01-0',
        '2027-01-0\n',
        `2027-01-0${letra(0)}`,
        `2027-01-0${letra(0xff11)}`,
      ],
      ...['a'.repeat(3000), 20270101, 1.8e12, null, true, [], ['2027-01-01'], {}, { $gt: '' }],
    ];
    await rechazados('entrada', malas);
    await rechazados('salida', malas);
  });

  it('al revés, cero o 367 noches, pasadas o a más de dos años: 400 con su código', () =>
    sinVender(async () => {
      for (const [desde, hasta, codigo] of [
        [12, 10, 'fechas_invalidas'],
        [10, 10, 'fechas_invalidas'],
        [10, 377, 'fechas_invalidas'],
        [-2, 1, 'entrada_pasada'],
        [731, 732, 'muy_lejana'],
      ] as const) {
        const r = await intentar(pedido(tipo.tipoId, { entrada: dia(desde), salida: dia(hasta) }));
        sinFuga(r, 400, codigo);
        expect(r.json?.codigo).toBe(`disponibilidad.${codigo}`);
      }
    }));

  it('cotizar: personas ausentes, repetidas, con signo, decimales o fuera de rango: 400', async () => {
    const llamar = await como('dueno');
    const colas = ['', 'personas=', 'personas=0', 'personas=21', 'personas=1.5', 'personas=-1'];
    colas.push('personas=1e1', 'personas=%2B1', 'personas=1&personas=2', 'personas[]=1');
    colas.push('personas=0x1', 'personas=100', 'personas=%D9%A2', 'personas=NaN');
    for (const c of colas)
      sinFuga(
        await llamar('GET', `${DISPONIBILIDAD}?entrada=${dia(10)}&salida=${dia(12)}&${c}`),
        400,
        c,
      );
    sinFuga(await llamar('GET', buscar(dia(10), dia(12))), 200, 'bien escrita');
  });
});

describe('ids y forma del cuerpo', () => {
  it('ids que no son uuid: 400', async () => {
    const malos = [
      null,
      7,
      '',
      'x',
      "' OR 1=1--",
      `{${tipo.tipoId}}`,
      `${tipo.tipoId} `,
      [tipo.tipoId],
    ];
    await rechazados('reservaId', malos);
    await rechazados('tipoId', malos);
    await rechazados('huespedId', [...malos.slice(1), undefined]);
  });

  it('lo que decide el servidor, de más o de prototipo: 400 y no vende', () =>
    sinVender(async () => {
      const extras: Record<string, unknown> = {
        ...{ empresaId: hotelB.empresaId, sedeId: hotelB.sedeId, sede_id: hotelA.sedeSinRol },
        ...{ numero: 1, precio: '1000.00', total: '1000.00', noches: [], politica: 0 },
        ...{ habitacionId: tipo.ids[1], estado: 'confirmada', rol: 'dueno', forzar: true },
        ...{ constructor: {}, toString: 'x', huesped: 'Nombre Libre', notas: 'a nombre de' },
      };
      for (const [campo, valor] of Object.entries(extras)) {
        const r = await intentar(pedido(tipo.tipoId, { [campo]: valor }));
        sinFuga(r, 400, campo);
        expect(r.texto).not.toMatch(/Nombre Libre|a nombre de/);
      }
    }));

  it('JSON roto, enorme, anidado, otro tipo de contenido o __proto__: 4xx sin fuga y sin vender', async () => {
    const cabeceras = {
      Authorization: `Bearer ${await tokenDe('dueno')}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    const bien = JSON.stringify(pedido(tipo.tipoId));
    const desde = ipNueva();
    await sinVender(async () => {
      for (const [crudo, tipoContenido = 'application/json'] of [
        ...[['{'], ['null'], ['[]'], ['"x"'], ['7'], [''], [`[${bien}]`], [`${bien}${bien}`]],
        ['['.repeat(20_000)],
        [`${bien.slice(0, -1)},"x":"${'a'.repeat(2_000_000)}"}`],
        [
          bien
            .replace('{', '{"__proto__":{"totalVisto":"240000.00"},')
            .replace('"personas":2,', ''),
        ],
        [bien, 'text/plain'],
        [bien, 'application/x-www-form-urlencoded'],
        [bien, 'application/json; charset=iso-8859-1'],
      ] as [string, string?][]) {
        const r = await pedir('POST', RESERVAS, {
          crudo,
          desde,
          cabeceras: { ...cabeceras, 'Content-Type': tipoContenido },
        });
        expect([400, 413, 415], `${tipoContenido} ${crudo.slice(0, 40)}`).toContain(r.estado);
        expect(r.texto).not.toMatch(FUGA);
      }
    });
  });

  it('el registro no guarda nada de lo anterior ni un error del servidor', () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_RESERVAS);
    expect(registro).not.toMatch(/"level":(50|60)|240000|Nombre Libre/);
  });
});
