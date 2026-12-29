import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { turnos } from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  debe,
  deshacerPase,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  rutaTraslados,
  sinFuga,
  sinPasar,
  traslado,
} from './apoyo-traslados';
import { administradoras } from './apoyo-anular';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos torcidos e ids reutilizados al pasar o deshacer (#101): nunca un 500 ni un peso de más. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let jefas: Empleado[];
let h: HotelListo;
let empresa: string;
let id: string;
const alguien = turnos(() => personal);
const jefa = turnos(() => jefas);

usarIpsDesde(35072);
beforeAll(async () => {
  await limpiarTraslados();
  h = await hotelListo(await como('dueno'), 6);
  personal = await recepcionistas(12);
  jefas = await administradoras(4);
  empresa = await fiada();
  id = (await h.conLlegada(alguien(), { companiaId: empresa })).id;
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const muestra = (v: unknown) => JSON.stringify(v)?.slice(0, 100) ?? 'undefined';

describe('el valor que se vio', () => {
  it('negativo, decimal, enorme, flotante, NaN o escrito raro: 400', () =>
    sinPasar(async () => {
      for (const saldoVisto of [
        ...['-240000.00', '-0.00', '0.00', '0', '240000', '240000.0', '240000.001', '240000.50'],
        ...['NaN', 'Infinity', '1e5', '2.4e5', '0x3A980', '٢٤٠٠٠٠.٠٠', ' 240000.00', '240,000.00'],
        ...['240000.00\n', '240000.00\u0000', '+240000.00', '00240000.00', '', '9'.repeat(400)],
        ...['99999999999999.00', '9999999999999.00', '1000000000000.00', ['240000.00']],
        ...[240000, 240000.0, -1, null, true],
        ...[{ $gt: '' }, { centavos: '24000000' }, undefined],
      ])
        sinFuga(
          await pasar(alguien(), id, traslado(empresa, { saldoVisto })),
          400,
          muestra(saldoVisto),
        );
    }));

  it('bien escrito pero falso, hasta el más grande que cabe: 409 sin decir cuánto es', () =>
    sinPasar(async () => {
      for (const saldoVisto of ['1.00', '239999.00', '240001.00', '999999999999.00'])
        niega(
          await pasar(alguien(), id, traslado(empresa, { saldoVisto })),
          409,
          'folio.saldo_cambio',
        );
    }));
});

describe('lo demás del cuerpo', () => {
  it('campos de más, de menos o de otro tipo: 400', () =>
    sinPasar(async () => {
      for (const cambios of [
        ...[{ monto: '1.00' }, { plazoDias: 90 }, { sedeId: randomUUID() }, { empresaId: 'x' }],
        ...[{ anulaId: randomUUID() }, { motivo: 'empresa-no-acepta' }, { autoriza: true }],
        ...[{ registradoEn: '2020-01-01' }, { reservaId: randomUUID() }, { constructor: 1 }],
        ...[0, 6, 1.5, '1', -1, null, NaN, [1], 2 ** 53].map((cuenta) => ({ cuenta })),
        ...['x', '', undefined, 5, [empresa], `${empresa}' --`, `${empresa} `].map(
          (companiaId) => ({
            companiaId,
          }),
        ),
        ...['x', null, {}, [randomUUID()], undefined].map((trasladoId) => ({ trasladoId })),
      ])
        sinFuga(await pasar(alguien(), id, traslado(empresa, cambios)), 400, muestra(cambios));
    }));

  it('JSON roto, ajeno, enorme o con __proto__: 4xx y nada pasa', () =>
    sinPasar(async () => {
      const bueno = JSON.stringify(traslado(empresa));
      for (const [crudo, estados] of [
        ...['{', '', 'null', '[]', '"x"', '[[[['].map((c) => [c, [400]] as const),
        [`${bueno.slice(0, -1)},"__proto__":{"autoriza":true}}`, [400]] as const,
        [`${bueno.slice(0, -1)},"cuenta":2,"cuenta":7}`, [400]] as const,
        [`{"a":"${'x'.repeat(300_000)}"}`, [400, 413]] as const,
        ['{"a":'.repeat(20_000), [400, 413]] as const,
      ]) {
        const r = await pedir('POST', rutaTraslados(id), {
          ...{ crudo, desde: ipNueva() },
          cabeceras: {
            Authorization: `Bearer ${personal[0]!.token}`,
            'X-Gesthor-Sede': hotelA.sedeId,
          },
        });
        expect(estados, `${crudo.slice(0, 40)} ${r.texto}`).toContain(r.estado);
        sinFuga(r, r.estado, crudo.slice(0, 40));
      }
    }));

  it('la reserva rota en la ruta: 404', () =>
    sinPasar(async () => {
      for (const mala of ['x', `${id}x`, "' OR 1=1", '%00', '..', '__proto__', randomUUID()]) {
        const ruta = mala === '%00' ? mala : encodeURIComponent(mala);
        const r = await pasar(alguien(), ruta, traslado(empresa));
        expect([400, 404], `${mala} ${r.texto}`).toContain(r.estado);
        sinFuga(r, r.estado, mala);
      }
    }));
});

describe('el identificador', () => {
  it('repetido con otra cuenta, empresa o reserva: 409; igual, aunque el valor ya no lo sea, lo de hoy', async () => {
    const otra = (await h.conLlegada(alguien(), { companiaId: empresa })).id;
    const p = await pasada(alguien(), otra, empresa);
    await sinPasar(async () => {
      for (const cambios of [{ cuenta: 2 }, { companiaId: randomUUID() }])
        niega(await pasar(alguien(), otra, { ...p, ...cambios }), 409, 'folio.id_en_uso');
      niega(await pasar(alguien(), id, p), 409, 'folio.id_en_uso');
      const mayusculas = { ...p, trasladoId: p.trasladoId.toUpperCase() };
      for (const igual of [p, mayusculas, { ...p, saldoVisto: '5.00' }]) {
        const r = await pasar(alguien(), otra, igual);
        sinFuga(r, 200, 'reintento');
        expect(r.json?.saldo).toBe('0.00');
      }
    });
    expect((await debe(empresa)).slice(0, 2)).toEqual([240_000, 1]);
  });

  it('el mismo en el otro hotel no choca ni avisa', async () => {
    const deB: Llamar = await como('dueno', 'hotelB');
    const suya = await fiada(null, 'hotelB');
    const alla = (await (await hotelListo(deB, 1)).conLlegada(deB)).id;
    const [uno] = [(await h.conLlegada(alguien(), { companiaId: empresa })).id];
    const p = await pasada(alguien(), uno, empresa);
    await pasada(deB, alla, suya, { trasladoId: p.trasladoId });
    expect((await debe(suya)).slice(0, 2)).toEqual([240_000, 1]);
    // Deshacer el de B no toca el de A.
    sinFuga(await deshacerPase(deB, alla, p.trasladoId), 200, 'deshacer en B');
    expect((await debe(suya))[0]).toBe(0);
    expect((await debe(empresa))[0]).toBe(480_000);
  });

  it('deshacer: sin motivo, inventado o con campos de más es 400; el inverso no se deshace', async () => {
    const otra = (await h.conLlegada(alguien(), { companiaId: empresa })).id;
    const { trasladoId } = await pasada(alguien(), otra, empresa);
    await sinPasar(async () => {
      for (const cuerpo of [
        ...[
          undefined,
          {},
          { motivo: null },
          { motivo: 'porque sí' },
          { motivo: ['cambio-la-cuenta'] },
        ],
        ...[{ motivo: 'cambio-la-cuenta', monto: '1.00' }, { motivo: '__proto__' }, []],
      ])
        sinFuga(await deshacerPase(jefa(), otra, trasladoId, cuerpo ?? null), 400, muestra(cuerpo));
    });
    const r = await deshacerPase(jefa(), otra, trasladoId);
    sinFuga(r, 200, 'deshacer');
    const vista = await alguien()('GET', rutaTraslados(otra));
    const inverso = (vista.json!.traslados as { id: string; anulacion: unknown }[]).find(
      (t) => t.anulacion,
    )!;
    niega(await deshacerPase(jefa(), otra, inverso.id), 409, 'folio.es_anulacion');
    niega(
      await deshacerPase(jefa(), otra, trasladoId, { motivo: 'empresa-no-acepta' }),
      ...([409, 'folio.ya_anulado'] as const),
    );
    // El id de un inverso no sirve para pasar otra vez.
    niega(
      await pasar(alguien(), otra, traslado(empresa, { trasladoId: inverso.id })),
      ...([409, 'folio.id_en_uso'] as const),
    );
  });
});

it('nada de esto dejó un 500 ni SQL en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/Failed query|traslados_folio_|"estado":500/);
});
