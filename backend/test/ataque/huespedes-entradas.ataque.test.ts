import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { limpio } from './apoyo-habitaciones';
import {
  buscar,
  BUSQUEDAS,
  cedula,
  celular,
  CONTACTO,
  ficha,
  fotoHuespedes,
  HUESPEDES,
  type Leido,
  letra,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  ruta,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { como, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Entradas hostiles del perfil del huésped (#72): nunca un 500, una traza ni un dato que sobre. */
let leido: Leido;
let id: string;
let duenoB: Llamar;

usarIpsDesde(107);
beforeAll(async () => {
  await limpiarHuespedes();
  leido = await ponerContacto('hotelB');
  id = (await sembrarFicha('hotelB', leido)).huespedId;
  duenoB = await como('dueno', 'hotelB');
});
afterAll(limpiarHuespedes);

type Peticion = [string, string, unknown];
/** Todas dan 400 limpio y la base queda igual. Corregir sirve de vía: registrar tiene tope por cuenta. */
async function rechazados(peticiones: readonly Peticion[], soloDueno = false): Promise<void> {
  const antes = await fotoHuespedes('hotelB');
  for (let i = 0; i < peticiones.length; i += 10) {
    const llamar = await como(soloDueno || i % 20 === 0 ? 'dueno' : 'administrador', 'hotelB');
    const tanda = peticiones.slice(i, i + 10);
    const rs = await Promise.all(tanda.map((p) => llamar(...p)));
    rs.forEach((r, j) => limpio(r, 400, JSON.stringify(tanda[j]).slice(0, 200)));
  }
  expect(await fotoHuespedes('hotelB')).toEqual(antes);
}
const corregir = (cambio: Record<string, unknown>): Peticion => [
  'PATCH',
  ruta(id),
  { version: 1, ...cambio },
];
const RAROS = [0, 7, 0x1b, 0x202e, 0x2066, 0x200b, 0x200d, 0xad, 0xe000, 0x3164, 0x2800, 0xe0041];
const OTROS: unknown[] = [1, 1.5, true, [], ['x'], {}, { $ne: null }];

describe('huéspedes: textos', () => {
  it('nombres y apellidos con controles, invisibles, zalgo, sin letras, largos o de otro tipo: 400', async () => {
    const malos: unknown[] = [
      ...RAROS.map((p) => `Ana${letra(p)}María`),
      `Ana${String.fromCharCode(0xd800)}`,
      `A${letra(0x301, 0x302, 0x303, 0x304, 0x305)}na`,
      ...['', ' ', '--', '123456', '🙂', 'a'.repeat(81), 'a'.repeat(201), 'a'.repeat(50_000)],
      letra(0xfdfa).repeat(5) + 'a'.repeat(76),
      ...OTROS,
    ];
    await rechazados([
      ...malos.flatMap((m) => [corregir({ nombres: m }), corregir({ apellidos: m })]),
      corregir({ nombres: null }),
    ]);
  });

  it('SQL, HTML y plantillas se guardan como texto y vuelven iguales, en JSON', async () => {
    const { huespedId } = await sembrarFicha('hotelB', leido);
    let version = 1;
    for (const nombres of [
      "x'); DROP TABLE huespedes;--",
      '<img src=x onerror=alert(1)>',
      '${7*7}{{razonSocial}}$&',
      'ñ'.repeat(80),
      letra(0x1d4d0).repeat(80),
    ]) {
      const r = await duenoB('PATCH', ruta(huespedId), { version, nombres });
      expect([r.estado, r.json?.nombres], nombres).toEqual([200, nombres]);
      expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
      version += 1;
    }
  });

  it('documentos y celulares imposibles, con SQL, invisibles o de otro tipo: 400', async () => {
    const numeros: unknown[] = [
      ...['', '0', '000', '12', '12345678901', '-', '1e9', '0x1234', "1' OR 1=1", '12345678;'],
      ...['１２３４５６７８９０１', '9'.repeat(41), '9'.repeat(60_000), 'ABCDE', '1234567a'],
      ...RAROS.map((p) => `123456${letra(p)}7`),
      letra(0x661, 0x662, 0x663, 0x664, 0x665, 0x666),
      ...[null, ...OTROS],
    ];
    const telefonos: unknown[] = [
      ...['', '+', '++573001234567', '300123456', '30012345678', '+57300', '+0123456789', '%'],
      ...["3001234567'--", '3001234567;', '+1'.padEnd(20, '2'), '9'.repeat(60_000)],
      ...RAROS.map((p) => `300123${letra(p)}4567`),
      ...OTROS,
    ];
    await rechazados([
      ...numeros.map((numero) => corregir({ documento: { tipo: 'cc', numero } })),
      ...telefonos.map((telefono) => corregir({ telefono })),
      ...['nit', 'CC', '__proto__', null, 1, 'ti'].map((tipo) =>
        corregir({ documento: { tipo, numero: cedula() } }),
      ),
      corregir({ telefono: null }),
      ...["%' OR '1'='1", '%', '_', '', 'a'.repeat(41), null, 1, ['1234567'], { $gt: '' }].map(
        (texto): Peticion => ['POST', BUSQUEDAS, { texto }],
      ),
    ]);
  });

  it('un mismo documento escrito de otra forma es el mismo: no se registra dos veces', async () => {
    const f = await registrar(duenoB, leido);
    const n = f.documento!.numero;
    const ancho = [...n].map((c) => letra(0xff10 + Number(c))).join('');
    const puntos = `${n.slice(0, 1)}.${n.slice(1, 4)}.${n.slice(4, 7)}-${n.slice(7)}`;
    for (const numero of [
      ` 00${n} `,
      puntos,
      ancho,
      `${n.slice(0, 5)}${letra(0xa0)}${n.slice(5)}`,
    ]) {
      const documento = { tipo: 'cc', numero };
      limpio(await duenoB('POST', HUESPEDES, ficha(leido, { documento })), 409, numero);
    }
  });
});

describe('huéspedes: cuerpo', () => {
  it('campos de más, versión o contacto mal formados: 400', async () => {
    const { empresaId } = inject('entorno').hotelA;
    const extra: Record<string, unknown>[] = [
      { empresaId },
      { sedeId: inject('entorno').hotelA.sedeId },
      { huespedId: id },
      { autorizacion: leido },
      { constructor: { prototype: { x: 1 } } },
      { documento: { tipo: 'cc', numero: cedula(), indice: 'x' } },
      ...[0, -1, 1.5, '1', null, 2_147_483_648, 1e300].map((version) => ({ version })),
    ];
    const contacto = { correo: 'datos@hotel.test', telefono: celular() };
    const decision = { decision: 'otorgada', previa: 1, ...leido };
    await rechazados([
      ...extra.map(corregir),
      ...[{ ...ficha(leido), empresaId }, { ...ficha(leido), autorizacion: null }, [], null].map(
        (c): Peticion => ['POST', HUESPEDES, c],
      ),
      ...[
        { ...decision, numero: 9 },
        { ...decision, tomadaPor: id },
        { ...decision, registradaEn: '2020-01-01' },
        { ...decision, canal: 'correo' },
        { decision: 'revocada', ...leido },
        { decision: 'borrada', canal: 'telefono' },
      ].map((c): Peticion => ['POST', ruta(id, '/autorizaciones'), c]),
    ]);
    await rechazados(
      [
        ...[
          { ...contacto, razonSocial: 'Otro' },
          { ...contacto, nit: '900123456' },
          ...['x', 'a@b', 'dátos@hotel.co', 'a@b.co\nBcc:x@y.co', `${'a'.repeat(250)}@b.co`, 1].map(
            (correo) => ({ ...contacto, correo }),
          ),
          ...['', '123', null].map((telefono) => ({ ...contacto, telefono })),
        ].map((c): Peticion => ['PUT', CONTACTO, c]),
      ],
      true,
    );
  });

  it('JSON roto, __proto__ y cuerpos enormes: 4xx sin repetir lo enviado', async () => {
    const cabeceras = {
      Authorization: `Bearer ${await tokenDe('dueno', 'hotelB')}`,
      'X-Gesthor-Sede': inject('entorno').hotelB.sedeId,
    };
    const numero = cedula();
    const desde = ipNueva();
    const antes = await fotoHuespedes('hotelB');
    for (const [crudo, estado] of [
      [`{"version":1,"documento":{"tipo":"cc","numero":"${numero}"`, 400],
      [`{"version":1,"nombres":"X","__proto__":{"empresaId":"${numero}"}}`, 400],
      [`{"version":1,"nombres":"${'a'.repeat(3_000_000)}"}`, 413],
      ['['.repeat(50_000), 400],
    ] as const) {
      const r = await pedir('PATCH', ruta(id), { crudo, cabeceras, desde });
      limpio(r, estado, crudo.slice(0, 60));
      expect(r.texto).not.toContain(numero);
    }
    expect(await fotoHuespedes('hotelB')).toEqual(antes);
    expect((await buscar(duenoB, numero)).json?.huespedes).toEqual([]);
  });
});
