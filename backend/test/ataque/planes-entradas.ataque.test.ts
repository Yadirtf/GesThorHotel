import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { registroDesde } from './apoyo-habitaciones';
import {
  activosDe,
  conPlan,
  FUGA_PLANES,
  gerentes,
  plan,
  PLANES,
  type PlanPedido,
  porTurnos,
  rutaDe,
  sinFuga,
  sinTocar,
  vaciarPlanes,
} from './apoyo-planes';
import { conToken, despedir, enVenta, pedido, recepcionistas, sinVender } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos hostiles a los planes (#79): tipos cambiados, montos imposibles, texto raro y campos de más. */
const { sedeId } = inject('entorno').hotelA;
const marca = registroDesde().length;
let personal: Awaited<ReturnType<typeof gerentes>>;
let alguien: () => Llamar;
let mio: PlanPedido;

usarIpsDesde(78);
beforeAll(async () => {
  await restaurarHoteles();
  personal = await gerentes(6);
  alguien = porTurnos(personal);
  mio = await conPlan(alguien());
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const MONTOS: readonly unknown[] = [
  ...[20000, 0, -1, 1e21, true, [], {}, ['20000']],
  ...['', ' ', '0', '-20000', '999', '1000000.01', '1000001', '20000.50', '2e4', '0x4e20', 'NaN'],
  ...['Infinity', '20,000', '20.000,00', '+20000', '２００００', '٢٠٠٠٠'],
  ...['99999999999999999.00', '20000; DROP TABLE planes', '1'.repeat(5000)],
];
const DESCUENTOS: readonly unknown[] = [
  ...[0, -1, 51, 100, 10.5, 1e-7, 1e21, 32768, 2147483648, '10', '', true, [10], {}, 'NaN'],
];
const NOMBRES: readonly unknown[] = [
  ...['', ' ', 'x', ' x ', '--', '🍳🍳', 'a\u0000b', 'a\u200bb', '\u202eonuyased', '\u3164\u3164'],
  ...['a\ud800b', 'a\u0301\u0301\u0301\u0301\u0301b', 'ñ'.repeat(41), 'x'.repeat(100_000)],
  ...[null, 7, true, [], {}, ['Con desayuno']],
];

describe('valores', () => {
  it('suplemento, descuento, nombre y condición imposibles: 400 y nada cambia', () =>
    sinTocar(async () => {
      const malos = [
        ...MONTOS.map((suplemento) => ({ suplemento })),
        ...DESCUENTOS.map((descuento) => ({ descuento })),
      ];
      for (const cambios of malos)
        sinFuga(await alguien()('PATCH', rutaDe(mio.planId), cambios), 400, muestra(cambios));
      // Crear tiene tope por cuenta: lo mismo, con lo más raro de cada lista.
      for (const cambios of [
        ...NOMBRES.map((nombre) => ({ nombre })),
        ...[0, 1, 'true', 'false', null, {}].map((noReembolsable) => ({ noReembolsable })),
        ...MONTOS.slice(0, 12).map((suplemento) => ({ suplemento })),
        ...DESCUENTOS.slice(0, 10).map((descuento) => ({ descuento })),
        { suplemento: null, descuento: null },
        ...[1, null, '', 'no-uuid', `{${randomUUID()}}`].map((planId) => ({ planId })),
      ])
        sinFuga(await alguien()('POST', PLANES, plan(cambios)), 400, muestra(cambios));
      const sinAjuste = await alguien()('PATCH', rutaDe(mio.planId), {
        suplemento: null,
        descuento: null,
      });
      expect(codigo(sinAjuste)).toBe('plan.sin_ajuste');
    }));

  it('campos de más, también los que no se pueden cambiar: 400', () =>
    sinTocar(async () => {
      const deMas: Record<string, unknown>[] = [
        ...[{ archivado: false }, { sedeId }, { empresaId: randomUUID() }, { id: randomUUID() }],
        ...[{ constructor: {} }, { archivado: true }],
      ];
      for (const cambios of deMas)
        sinFuga(await alguien()('POST', PLANES, plan(cambios)), 400, muestra(cambios));
      const ajuste = { descuento: 5 };
      for (const cambios of [
        ...deMas,
        ...[{ nombre: 'Otro' }, { noReembolsable: false }, { planId: mio.planId }],
      ])
        sinFuga(
          await alguien()('PATCH', rutaDe(mio.planId), { ...ajuste, ...cambios }),
          400,
          muestra(cambios),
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
      for (const texto of ['{', 'null', '[]', '"x"', '7', `${'['.repeat(9000)}${']'.repeat(9000)}`])
        sinFuga(await crudo('PATCH', rutaDe(mio.planId), texto), 400, texto.slice(0, 20));
      for (const texto of [
        '{"descuento":1e400}',
        '{"descuento":5,"__proto__":{"archivado":true}}',
        '{"descuento":5,"descuento":99}',
      ])
        sinFuga(await crudo('PATCH', rutaDe(mio.planId), texto), 400, texto);
      const enorme = JSON.stringify(plan({ nombre: 'x'.repeat(2_000_000) }));
      sinFuga(await crudo('POST', PLANES, enorme), 413, 'enorme');
    }));

  it('planId raro al reservar: 400 o que no existe, nunca la tarifa normal en silencio', () =>
    sinVender(async () => {
      const { tipoId } = await enVenta(alguien(), 1);
      const [e] = await recepcionistas(1);
      const vender = conToken(e!.token, sedeId);
      for (const planId of ['', 'x', 0, false, [], {}, [mio.planId], `${mio.planId} `, '%00'])
        sinFuga(
          await vender('POST', '/api/v1/reservas', pedido(tipoId, { planId })),
          400,
          muestra(planId),
        );
      for (const cambios of [{ plan: mio.planId }, { noReembolsable: false }])
        sinFuga(
          await vender('POST', '/api/v1/reservas', pedido(tipoId, cambios)),
          400,
          muestra(cambios),
        );
    }));
});

describe('nombres', () => {
  it('dos que se leen igual no conviven: mayúsculas, espacios y acentos descompuestos', async () => {
    await vaciarPlanes();
    await conPlan(alguien(), { nombre: 'Pensión  Média' });
    for (const nombre of ['PENSIÓN MÉDIA', '  pensión média ', 'Pensio\u0301n Me\u0301dia']) {
      const r = await alguien()('POST', PLANES, plan({ nombre }));
      sinFuga(r, 409, nombre);
      expect(codigo(r)).toBe('plan.nombre_en_uso');
    }
    expect((await activosDe(sedeId)).map((p) => p.nombre)).toEqual(['Pensión Média']);
  });

  it('letras que cada lado pasa a minúscula distinto, y 40 caracteres de varios bytes: nunca 500', async () => {
    await vaciarPlanes();
    for (const [nombre, otro] of [
      ['İSTANBUL', 'i̇stanbul'],
      ['ΟΔΟΣ', 'οδος'],
      ['STRAẞE', 'straße'],
    ]) {
      sinFuga(await alguien()('POST', PLANES, plan({ nombre })), 201, nombre!);
      const r = await alguien()('POST', PLANES, plan({ nombre: otro }));
      expect([201, 409], `${nombre} → ${r.texto}`).toContain(r.estado);
      sinFuga(r, r.estado, otro!);
    }
    for (const nombre of ['ñ'.repeat(40), '𝒜'.repeat(40), `<img src=x onerror=alert(1)>`]) {
      const r = await alguien()('POST', PLANES, plan({ nombre }));
      sinFuga(r, 201, nombre);
      expect(r.json?.nombre).toBe(nombre);
      expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
    }
  });

  it('nada interno quedó en el registro', () => {
    expect(registroDesde(marca)).not.toMatch(FUGA_PLANES);
  });
});

const muestra = (valor: unknown): string => JSON.stringify(valor)?.slice(0, 120) ?? 'undefined';
