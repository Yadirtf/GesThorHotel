import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  conRoles,
  debe,
  fiada,
  hotelListo,
  limpiarTraslados,
  pasada,
  sinPasar,
} from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#101): qué deja hacer la base sobre lo que deben las empresas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const usuario = randomUUID() as string;
const enCentro = { empresaId, activa: centro, usuario };
const lasDos = { ...enCentro, sedes: [centro, playa] };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId, usuario };
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
const FUERA = '23514';
const REPETIDA = '23505';
let empresa: string;
let deEmpresaB: string;
let reserva: string;
let enPlaya: string;
let deReservaB: string;
let vivo: string;

usarIpsDesde(33536);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  // Pasar tiene tope por persona, y al dueño lo comparten todos los archivos.
  const ana = await conRoles('recepcion', 'recepcion');
  const [allaDueno, otroDueno] = [
    await como('dueno', 'hotelA', playa),
    await como('dueno', 'hotelB'),
  ];
  empresa = await fiada();
  deEmpresaB = await fiada(null, 'hotelB');
  reserva = (await (await hotelListo(dueno, 1)).conLlegada(ana.llamar, { companiaId: empresa })).id;
  enPlaya = (await (await hotelListo(allaDueno, 1)).conLlegada(ana.enOtra, { companiaId: empresa }))
    .id;
  deReservaB = (await (await hotelListo(otroDueno, 1)).conLlegada(otroDueno)).id;
  vivo = (await pasada(ana.llamar, reserva, empresa)).trasladoId;
  await pasada(ana.enOtra, enPlaya, empresa);
  await pasada(otroDueno, deReservaB, deEmpresaB);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const PASAR = `INSERT INTO public.traslados_folio
  (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias, anula_id, motivo)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresaId, sede: centro, id: randomUUID(), reserva, cuenta: 1, empresa, monto: '1000' },
    ...{ plazo: 30, anula: null, motivo: null, ...cambios },
  });

describe('permisos', () => {
  it('cambiar, borrar, vaciar, poner la fecha o apagar lo que cuida: ningún rol puede', () =>
    sinPasar(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          ...[
            'monto = 1',
            'id = id',
            `compania_id = '${deEmpresaB}'`,
            'registrado_en = now()',
            'registrado_por = id',
          ].map((c) => `UPDATE public.traslados_folio SET ${c}`),
          'DELETE FROM public.traslados_folio',
          'TRUNCATE public.traslados_folio CASCADE',
          'DROP TABLE public.traslados_folio CASCADE',
          'DROP POLICY aislamiento ON public.traslados_folio',
          'ALTER TABLE public.traslados_folio NO FORCE ROW LEVEL SECURITY',
          'ALTER TABLE public.companias DISABLE TRIGGER compania_sin_deuda',
          'ALTER TABLE public.estadias DISABLE TRIGGER llegada_sin_traslado',
          'CREATE OR REPLACE FUNCTION public.deuda_de_compania(uuid) RETURNS numeric LANGUAGE sql AS $$ SELECT 0 $$',
          'SET LOCAL session_replication_role = replica',
          `INSERT INTO public.traslados_folio (registrado_en) VALUES (now())`,
          `INSERT INTO public.traslados_folio (registrado_por) VALUES (gen_random_uuid())`,
          'SELECT public.compania_sin_deuda()',
        ])
          expect([SIN_PERMISO, '0A000'], `${rol} ${sql}`).toContain(
            await resultadoSql(enCentro, sql, [], rol),
          );
    }));

  it('los demás roles ni leen, ni pasan, ni preguntan cuánto debe', () =>
    sinPasar(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const [sql, valores] of [
          ['TABLE public.traslados_folio', []],
          [PASAR, fila()],
          ['SELECT public.deuda_de_compania($1)', [empresa]],
        ] as const)
          expect(await resultadoSql(lasDos, sql, [...valores], rol), rol).toBe(SIN_PERMISO);
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee solo lo suyo y sin contexto nada', async () => {
    for (const [contexto, n] of [
      ...[[{}, 0] as const, [{ empresaId }, 0] as const, [enCentro, 1] as const],
      ...[[lasDos, 2] as const, [deB, 1] as const],
      [{ empresaId: hotelB.empresaId, activa: centro, sedes: [centro, playa] }, 0] as const,
    ])
      expect(await resultadoSql(contexto, 'SELECT 1 FROM public.traslados_folio')).toBe(n);
  });

  it('pasar en otra sede u hotel, o con la reserva o la empresa ajena: no entra', () =>
    sinPasar(async () => {
      for (const [contexto, cambios, codigo] of [
        [lasDos, { sede: playa, reserva: enPlaya }, SIN_PERMISO],
        [enCentro, { empresaId: hotelB.empresaId, sede: hotelB.sedeId }, SIN_PERMISO],
        [deB, {}, SIN_PERMISO],
        [{}, {}, SIN_PERMISO],
        [lasDos, { reserva: enPlaya }, SIN_LLAVE],
        [enCentro, { reserva: deReservaB }, SIN_LLAVE],
        [enCentro, { empresa: deEmpresaB }, SIN_LLAVE],
        [enCentro, { id: vivo }, REPETIDA],
        // Sin decir quién, tampoco.
        [{ ...enCentro, usuario: '' }, {}, '23502'],
      ] as const)
        expect(await resultadoSql(contexto, PASAR, fila(cambios)), JSON.stringify(cambios)).toBe(
          codigo,
        );
    }));

  it('valores imposibles y anulaciones que no son el inverso exacto: no entran', () =>
    sinPasar(async () => {
      const inverso = { anula: vivo, motivo: 'cambio-la-cuenta', monto: '-240000' };
      for (const cambios of [
        ...['0', '-1', '0.5', 'NaN', '1000000000001'].map((monto) => ({ monto })),
        ...['Infinity', '1e30'].map((monto) => ({ monto })),
        ...[0, 6, -1].map((cuenta) => ({ cuenta })),
        ...[0, 91, -30].map((plazo) => ({ plazo })),
        ...[{ motivo: 'empresa-no-acepta' }, { ...inverso, motivo: null }],
        ...['-239999', '240000', '-240001', 'NaN'].map((monto) => ({ ...inverso, monto })),
        ...[
          { ...inverso, motivo: 'porque sí' },
          { ...inverso, anula: randomUUID() },
        ],
      ])
        expect([FUERA, '22003'], JSON.stringify(cambios)).toContain(
          await resultadoSql(enCentro, PASAR, fila(cambios)),
        );
      // El de otra sede, aunque se vean las dos.
      const [ajeno] = await comoRol(lasDos, async (c) => {
        const { rows } = await c.query<{ id: string }>(
          'SELECT id FROM public.traslados_folio WHERE reserva_id = $1',
          [enPlaya],
        );
        return rows;
      });
      expect(await resultadoSql(lasDos, PASAR, fila({ ...inverso, anula: ajeno!.id }))).toBe(FUERA);
    }));

  it('la anulación copia la empresa y la cuenta del original, y solo cabe una', async () => {
    const [otra, id] = [await fiada(), randomUUID()];
    const uno = fila({ id, monto: '7000', cuenta: 3 });
    const inverso = { anula: id, motivo: 'empresa-equivocada', monto: '-7000', empresa: otra };
    await comoRol(enCentro, async (c) => {
      await c.query(PASAR, uno);
      await c.query(PASAR, fila({ ...inverso, cuenta: 2, plazo: 1 }));
      const dos = c.query(PASAR, fila(inverso));
      await expect(dos).rejects.toMatchObject({ code: REPETIDA });
      await c.query('ROLLBACK');
      await c.query('BEGIN');
    });
    expect(await debe(otra)).toEqual([0, 0, 0]);
  });
});
