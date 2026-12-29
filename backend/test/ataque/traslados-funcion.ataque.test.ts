import type { PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { conRoles, fiada, hotelListo, limpiarTraslados, pasada, sinPasar } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** `deuda_de_compania` amplía por un momento las sedes (#101): que no las deje abiertas ni cruce de hotel. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
let empresa: string;
let deEmpresaB: string;
let conSaldo: { id: string; llegadaId: string };

usarIpsDesde(33792);
beforeAll(async () => {
  await limpiarTraslados();
  const [aqui, alla, enB] = [
    await como('dueno'),
    await como('dueno', 'hotelA', playa),
    await como('dueno', 'hotelB'),
  ];
  [empresa, deEmpresaB] = [await fiada(), await fiada(null, 'hotelB')];
  // Pasar tiene tope por persona, y al dueño lo comparten todos los archivos.
  const ana = await conRoles('recepcion', 'recepcion');
  const suya = { companiaId: empresa };
  conSaldo = await (await hotelListo(aqui, 1)).conLlegada(ana.llamar, suya);
  await pasada(ana.llamar, conSaldo.id, empresa);
  await pasada(
    ana.enOtra,
    (await (await hotelListo(alla, 1)).conLlegada(ana.enOtra, suya)).id,
    empresa,
  );
  await pasada(enB, (await (await hotelListo(enB, 1)).conLlegada(enB)).id, deEmpresaB);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const deuda = async (c: PoolClient, de = empresa) =>
  (await c.query<{ d: string }>('SELECT public.deuda_de_compania($1)::text AS d', [de])).rows[0]!.d;
const sedes = async (c: PoolClient) =>
  (await c.query<{ s: string }>("SELECT current_setting('app.sedes', true) AS s")).rows[0]!.s;
const visibles = async (c: PoolClient) =>
  (await c.query('SELECT 1 FROM public.traslados_folio')).rowCount;
const poner = (c: PoolClient, llave: string, valor: string) =>
  c.query('SELECT set_config($1, $2, true)', [llave, valor]);

describe('después de preguntar', () => {
  it('las sedes quedan como estaban, también las raras', () =>
    comoRol(enCentro, async (c) => {
      for (const previas of [centro, `${centro},${playa}`, '', `${randomUUID()}`]) {
        await poner(c, 'app.sedes', previas);
        const antes = await visibles(c);
        expect(await deuda(c)).toBe('480000.00');
        expect(await sedes(c)).toBe(previas);
        expect(await visibles(c)).toBe(antes);
      }
    }));

  it('si falla a la mitad no quedan todas abiertas', () =>
    comoRol(enCentro, async (c) => {
      for (const [llave, malo] of [
        ['app.empresa_id', 'x'],
        ['app.empresa_id', "' OR 1=1"],
        ['statement_timeout', '1'],
      ] as const) {
        await c.query('SAVEPOINT s');
        await poner(c, llave, malo);
        const lenta =
          llave === 'statement_timeout'
            ? c.query('SELECT public.deuda_de_compania($1) FROM generate_series(1, 200000)', [
                empresa,
              ])
            : c.query('SELECT public.deuda_de_compania($1)', [empresa]);
        await expect(lenta, malo).rejects.toThrow();
        await c.query('ROLLBACK TO SAVEPOINT s');
        expect(await sedes(c), llave).toBe(centro);
        expect(await visibles(c)).toBe(1);
      }
    }));

  it('dos sentencias en la misma, una subconsulta o un cursor no ven más de su sede', () =>
    comoRol(enCentro, async (c) => {
      for (const sql of [
        'SELECT t.id FROM public.traslados_folio t WHERE public.deuda_de_compania($1) > 0',
        'WITH d AS MATERIALIZED (SELECT public.deuda_de_compania($1) AS n) SELECT t.id FROM d, public.traslados_folio t',
        'SELECT (SELECT count(*) FROM public.traslados_folio) FROM (SELECT public.deuda_de_compania($1)) d',
      ])
        expect((await c.query(sql, [empresa])).rowCount, sql).toBe(1);
    }));
});

describe('de otro hotel', () => {
  it('con cualquier contexto, la deuda ajena es cero', async () => {
    const casos = [
      { empresaId: hotelB.empresaId, activa: centro, sedes: [centro, playa] },
      { empresaId: hotelB.empresaId, activa: hotelB.sedeId },
      { empresaId, activa: '', sedes: [] },
      { empresaId: randomUUID(), activa: centro },
      {},
    ];
    expect(await Promise.all(casos.map((c) => comoRol(c, (cliente) => deuda(cliente))))).toEqual([
      '0',
      '0',
      '480000.00',
      '0',
      '0',
    ]);
    const desdeA = { ...enCentro, sedes: [centro, hotelB.sedeId, hotelB.sedeSinRol] };
    expect(await comoRol(desdeA, (c) => deuda(c, deEmpresaB))).toBe('0');
  });

  it('una función o tabla temporal con el mismo nombre no la engaña', async () => {
    await comoRol(enCentro, async (c) => {
      await c.query('SET LOCAL search_path = pg_temp, public');
      await c
        .query('SAVEPOINT s; CREATE TEMP TABLE traslados_folio (monto numeric)')
        .catch(() => c.query('ROLLBACK TO SAVEPOINT s'));
      expect(await deuda(c)).toBe('480000.00');
    });
  });
});

it('por SQL directo tampoco se archiva a quien debe ni se deshace el check-in', () =>
  sinPasar(async () => {
    const archivar = 'UPDATE public.companias SET archivada = true WHERE id = $1';
    for (const contexto of [enCentro, { empresaId, activa: '', sedes: [] }])
      expect(await resultadoSql(contexto, archivar, [empresa])).toBe('23503');
    const soltar = 'UPDATE public.estadias SET llegada_id = NULL WHERE reserva_id = $1';
    for (const contexto of [enCentro, { ...enCentro, sedes: [centro, playa] }])
      expect(await resultadoSql(contexto, soltar, [conSaldo.id])).toBe('23503');
  }));
