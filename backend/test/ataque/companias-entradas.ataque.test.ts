import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  BUSQUEDAS,
  compania,
  type CompaniaPedida,
  COMPANIAS,
  conCompania,
  FUGA_COMPANIAS,
  muestra,
  rutaDe,
  sinFuga,
  sinTocar,
  vaciarCompanias,
} from './apoyo-companias';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes, porTurnos } from './apoyo-planes';
import { despedir } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos hostiles a las empresas (#92): tipos cambiados, límites, texto raro y campos de más. */
const { sedeId } = inject('entorno').hotelA;
const marca = registroDesde().length;
let personal: Awaited<ReturnType<typeof gerentes>>;
let alguien: () => Llamar;
let mia: CompaniaPedida;

usarIpsDesde(7168);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  personal = await gerentes(10);
  alguien = porTurnos(personal);
  mia = await conCompania(alguien());
});
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

const TIPOS_RAROS: readonly unknown[] = [7, true, [], {}, ['x']];
const NITS: readonly unknown[] = [
  ...[null, 900373913, ...TIPOS_RAROS, '', ' ', '0', '12345', '0123456789', '1'.repeat(16)],
  ...['900373913-5', '900373913-', '900373913-44', '900-373-913', '-900373913', '+900373913'],
  ...['9e8', '900373913\u0000', '９００３７３９１３', '٩٠٠٣٧٣٩١٣', '900373913; DROP TABLE x'],
  ...['1'.repeat(50_000), 'NaN'],
];
const NOMBRES: readonly unknown[] = [
  ...[null, ...TIPOS_RAROS, '', ' ', 'x', ' x ', '--', '🍳🍳', 'a\u0000b', 'a\u200bb'],
  ...['\u202eonuyased', '\u3164\u3164', 'a\ud800b', `a${'\u0301'.repeat(5)}b`, 'ñ'.repeat(201)],
  ...['x'.repeat(100_000)],
];
const CORREOS: readonly unknown[] = [
  ...[...TIPOS_RAROS, '', ' ', 'a', 'a@b', '@b.co', 'a@@b.co', 'ñ@b.co', 'a b@c.co', 'a@b.c\u0000'],
  ...['a@b.co\r\nBcc: x@y.co', `${'a'.repeat(250)}@b.co`, 'v\u0131ctima@b.co'],
];
const TELEFONOS: readonly unknown[] = [
  ...[3001234567, ...TIPOS_RAROS, '', '123', '2001234567', '+0123456789', '+57123', '+573001'],
  ...['300123456\u0000', '3001234567;', '3001234567 ext 2', `+${'1'.repeat(16)}`, 'abc'],
];
const CREDITOS: readonly unknown[] = [
  ...[7, true, [], {}, 'x', { plazoDias: 30 }, { cupo: '1000' }, { plazoDias: 30, cupo: 5000 }],
  ...[0, -1, 91, 1.5, 1e21, 32768, '30', null, true, [30]].map((plazoDias) => ({
    ...{ plazoDias, cupo: null },
  })),
  ...['', ' ', '0', '-1', '-0.01', '0.99', '1000.50', '1000000001', '1000000000.01', '1e6'].map(
    (cupo) => ({ plazoDias: 30, cupo }),
  ),
  ...[
    'NaN',
    'Infinity',
    '0x10',
    '5.000.000',
    '５０００',
    '+5000',
    '1; SELECT 1',
    '9'.repeat(40),
  ].map((cupo) => ({ plazoDias: 30, cupo })),
  { plazoDias: 30, cupo: null, tope: '1' },
];

describe('valores imposibles', () => {
  it('al editar: 400 y nada cambia', () =>
    sinTocar(async () => {
      for (const cambios of [
        ...NOMBRES.map((razonSocial) => ({ razonSocial })),
        ...CORREOS.map((correo) => ({ correo })),
        ...TELEFONOS.map((telefono) => ({ telefono })),
        ...CREDITOS.map((credito) => ({ credito })),
        { correo: null, telefono: null },
        ...[0, -1, 1.5, '1', null, true, 1e21, 'NaN'].map((version) => ({ version })),
      ]) {
        const cuerpo = { version: 1, ...cambios };
        sinFuga(await alguien()('PATCH', rutaDe(mia.companiaId), cuerpo), 400, muestra(cambios));
      }
      sinFuga(
        await alguien()('PATCH', rutaDe(mia.companiaId), { correo: null }),
        400,
        'sin versión',
      );
    }));

  it('al registrar: 400 y nada queda', () =>
    sinTocar(async () => {
      for (const cambios of [
        ...NITS.map((nit) => ({ nit })),
        ...[NOMBRES, CORREOS, TELEFONOS].flatMap((lista, i) =>
          lista.slice(-9).map((v) => ({ [['razonSocial', 'correo', 'telefono'][i]!]: v })),
        ),
        ...CREDITOS.slice(8, 28).map((credito) => ({ credito })),
        { correo: null, telefono: null },
        ...[1, null, '', 'no-uuid', `{${randomUUID()}}`].map((companiaId) => ({ companiaId })),
      ])
        sinFuga(await alguien()('POST', COMPANIAS, compania(cambios)), 400, muestra(cambios));
    }));

  it('campos de más, también los que decide el servidor: 400 en todas', () =>
    sinTocar(async () => {
      for (const cambios of [
        ...[{ archivada: true }, { archivada: false }, { empresaId: randomUUID() }, { sedeId }],
        ...[{ nombre_busqueda: 'x' }, { rol: 'dueno' }, { constructor: {} }, { plazoDias: 90 }],
      ]) {
        sinFuga(await alguien()('POST', COMPANIAS, compania(cambios)), 400, muestra(cambios));
        const ajuste = { version: 1, telefono: '3010000000', ...cambios };
        sinFuga(await alguien()('PATCH', rutaDe(mia.companiaId), ajuste), 400, muestra(cambios));
        const busqueda = { texto: '', archivadas: false, ...cambios };
        if (!('archivada' in cambios))
          sinFuga(await alguien()('POST', BUSQUEDAS, busqueda), 400, muestra(cambios));
      }
      sinFuga(await alguien()('POST', COMPANIAS, compania({ version: 9 })), 400, 'version');
      for (const fijo of [{ nit: '900373913' }, { companiaId: randomUUID() }])
        sinFuga(
          await alguien()('PATCH', rutaDe(mia.companiaId), { version: 1, ...fijo }),
          400,
          muestra(fijo),
        );
    }));

  it('JSON roto, enorme o con __proto__: 4xx sin trazas', () =>
    sinTocar(async () => {
      const crudo = (metodo: string, ruta: string, texto: string) =>
        pedir(metodo, ruta, {
          crudo: texto,
          cabeceras: { Authorization: `Bearer ${personal[0]!.token}`, 'X-Gesthor-Sede': sedeId },
          desde: ipNueva(),
        });
      const ruta = rutaDe(mia.companiaId);
      for (const texto of [
        ...['{', 'null', '[]', '"x"', '7', `${'['.repeat(9000)}${']'.repeat(9000)}`],
        '{"version":1,"__proto__":{"archivada":true}}',
        '{"version":1,"credito":{"plazoDias":1e400,"cupo":null}}',
        '{"version":1,"credito":{"plazoDias":5,"cupo":null,"__proto__":{"cupo":"1"}}}',
      ])
        sinFuga(await crudo('PATCH', ruta, texto), 400, texto.slice(0, 60));
      const enorme = JSON.stringify(compania({ razonSocial: 'x'.repeat(2_000_000) }));
      sinFuga(await crudo('POST', COMPANIAS, enorme), 413, 'enorme');
    }));
});

it('nada interno ni ningún dato quedó en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FUGA_COMPANIAS);
  expect(registro).not.toMatch(FUGA);
  for (const dato of [mia.nit, mia.correo, mia.razonSocial])
    expect(registro).not.toContain(String(dato));
});
