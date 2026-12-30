import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  AYER,
  cerrados,
  cerradoHasta,
  limpiarCierres,
  noche,
  sinCerrar,
  sinCierres,
} from './apoyo-cierre';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';

/** Con las credenciales de la API robadas (#109): qué deja hacer la base con los días cerrados. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, FUERA_DE_ORDEN] = ['42501', '23514'];
const INSERTAR =
  'INSERT INTO public.cierres_dia (empresa_id, sede_id, fecha, habitaciones) VALUES ($1, $2, $3, $4)';
const uno = (fecha: string, sede = centro, empresa = empresaId, habitaciones = 1) => [
  ...[empresa, sede, fecha, habitaciones],
];

beforeAll(limpiarCierres);
afterAll(limpiarCierres);
beforeEach(sinCierres);

describe('de quién', () => {
  it('no se cierra en otra sede ni en otro hotel, tampoco con las dos permitidas o sin contexto', () =>
    sinCerrar(async () => {
      for (const [contexto, fila] of [
        [ambas, uno(AYER, playa)],
        [ambas, uno(AYER, hotelB.sedeId)],
        [ambas, uno(AYER, hotelB.sedeId, hotelB.empresaId)],
        [ambas, uno(AYER, centro, hotelB.empresaId)],
        [{ empresaId }, uno(AYER)],
        [{ activa: centro }, uno(AYER)],
      ] as const)
        expect(await resultadoSql(contexto, INSERTAR, [...fila]), String(fila)).toBe(SIN_PERMISO);
      // Dice ser del hotel A con la sede activa de B: la sede no es de esa empresa.
      const cruzada = { empresaId, activa: hotelB.sedeId };
      expect(await resultadoSql(cruzada, INSERTAR, uno(AYER, hotelB.sedeId))).toBe('23503');
    }));

  it('solo se leen los de sus sedes', async () => {
    for (const h of [hotelA, { empresaId, sedeId: playa }, hotelB]) await cerradoHasta(h, AYER);
    const sedes = (contexto: Parameters<typeof comoRol>[0]) =>
      comoRol(contexto, async (c) =>
        (await c.query<{ s: string }>('SELECT sede_id AS s FROM public.cierres_dia')).rows
          .map((f) => f.s)
          .sort(),
      );
    expect(await sedes({})).toEqual([]);
    expect(await sedes({ empresaId })).toEqual([]);
    expect(await sedes(enCentro)).toEqual([centro]);
    expect(await sedes(ambas)).toEqual([centro, playa].sort());
    expect(await sedes({ empresaId, activa: hotelB.sedeId })).toEqual([]);
  });
});

describe('en orden', () => {
  it('ni hoy, ni el futuro, ni una fecha imposible, aunque nunca haya cerrado', () =>
    sinCerrar(async () => {
      for (const fecha of [noche(0), noche(1), '2100-01-01', 'infinity', '-infinity', '2019-12-31'])
        expect(await resultadoSql(enCentro, INSERTAR, uno(fecha)), fecha).toBe(FUERA_DE_ORDEN);
      expect(await resultadoSql(enCentro, INSERTAR, uno(AYER, centro, empresaId, -1))).toBe(
        FUERA_DE_ORDEN,
      );
      // Cambiar la zona horaria de la sesión no adelanta el reloj del hotel.
      const adelantado = comoRol(enCentro, async (c) => {
        await c.query("SET LOCAL TimeZone = 'Pacific/Kiritimati'");
        await c.query(INSERTAR, uno(noche(0)));
      });
      await expect(adelantado).rejects.toMatchObject({ code: FUERA_DE_ORDEN });
    }));

  it('no se salta un día, ni hacia atrás, ni repetido, ni varios de una vez con un hueco', async () => {
    await cerradoHasta(hotelA, noche(-5));
    await sinCerrar(async () => {
      for (const n of [-3, -1, -5, -6, -300])
        expect(await resultadoSql(enCentro, INSERTAR, uno(noche(n))), String(n)).toBe(
          FUERA_DE_ORDEN,
        );
      for (const [a, b] of [
        [-4, -2],
        [-3, -4],
        [-4, -4],
      ])
        expect(
          await resultadoSql(enCentro, `${INSERTAR}, ($1, $2, $5, $4)`, [
            ...[...uno(noche(a!)), noche(b!)],
          ]),
          `${a} y ${b}`,
        ).toBe(FUERA_DE_ORDEN);
    });
    expect(await resultadoSql(enCentro, INSERTAR, uno(noche(-4)))).toBe(1);
  });

  it('no se salta un día escondiéndole a la base los ya cerrados con una lista de sedes sin la activa', async () => {
    await cerradoHasta(hotelA, noche(-5));
    for (const sedes of [[], [playa]]) {
      const escondida = { ...enCentro, sedes };
      const r = await resultadoSql(escondida, INSERTAR, uno(AYER));
      expect.soft(r, `sedes: ${sedes.length}`).not.toBe(1);
      expect.soft(await cerrados(centro)).toEqual([noche(-5)]);
      await cerradoHasta(hotelA, noche(-5));
    }
  });

  it('dos transacciones a la vez no dejan un hueco', async () => {
    await cerradoHasta(hotelA, noche(-5));
    await comoRol(enCentro, async (c) => {
      await c.query(INSERTAR, uno(noche(-4)));
      // La otra todavía no ve la −4 y no puede apoyarse en ella.
      expect(await resultadoSql(enCentro, INSERTAR, uno(noche(-3)))).toBe(FUERA_DE_ORDEN);
    });
    expect(await cerrados(centro)).toEqual([noche(-5), noche(-4)]);
  });
});

describe('para siempre', () => {
  it('no se borra, no se corrige ni se le quitan las defensas', async () => {
    await cerradoHasta(hotelA, noche(-5));
    await sinCerrar(async () => {
      for (const sql of [
        'DELETE FROM public.cierres_dia',
        'TRUNCATE public.cierres_dia',
        ...['habitaciones = 0', 'fecha = fecha - 1', 'sede_id = sede_id', 'empresa_id = empresa_id']
          .map((c) => `UPDATE public.cierres_dia SET ${c}`)
          .concat('SET LOCAL session_replication_role = replica'),
        'ALTER TABLE public.cierres_dia DISABLE TRIGGER cerrar_dias_en_orden',
        'DROP TRIGGER cerrar_dias_en_orden ON public.cierres_dia',
        'ALTER TABLE public.cierres_dia DISABLE ROW LEVEL SECURITY',
        'DROP POLICY aislamiento ON public.cierres_dia',
        'SELECT 1 FROM public.cierres_dia FOR UPDATE',
      ])
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
      expect(
        await resultadoSql(
          enCentro,
          `${INSERTAR} ON CONFLICT (empresa_id, sede_id, fecha) DO UPDATE SET habitaciones = 0`,
          uno(noche(-5)),
        ),
      ).toBe(SIN_PERMISO);
    });
  });

  it('los demás roles ni los leen ni los escriben', () =>
    sinCerrar(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_sesion', 'gesthor_lectura'])
        for (const [sql, valores] of [
          [INSERTAR, uno(AYER)],
          ['SELECT 1 FROM public.cierres_dia', []],
          ['DELETE FROM public.cierres_dia', []],
        ] as const)
          expect(await resultadoSql(enCentro, sql, [...valores], rol), `${rol}: ${sql}`).toBe(
            SIN_PERMISO,
          );
    }));
});
