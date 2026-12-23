import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, enVenta, recepcionistas, sinVender, vendida } from './apoyo-reservas';
import { como, estadoEnBase, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#80): qué deja hacer la base sobre las reservas y sus noches. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
const REPETIDO = '23505';
const FUERA_DE_RANGO = '23514';
const TABLAS = ['reservas', 'noches_reserva'] as const;
let mio: TipoSembrado;
let vecino: TipoSembrado;
let ajeno: TipoSembrado;
let mia: string;
let deVecino: string;
let deAjeno: string;

usarIpsDesde(90);
beforeAll(async () => {
  await restaurarHoteles();
  const vender = async (llamar: Llamar, tipoId: string) =>
    (await vendida(llamar, tipoId)).p.reservaId;
  mio = await enVenta(await como('dueno'), 2);
  vecino = await enVenta(await como('dueno', 'hotelA', playa), 2);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 2);
  mia = await vender((await recepcionistas(1))[0]!.llamar, mio.tipoId);
  deVecino = await vender((await recepcionistas(1, 'hotelA', playa))[0]!.llamar, vecino.tipoId);
  deAjeno = await vender((await recepcionistas(1, 'hotelB'))[0]!.llamar, ajeno.tipoId);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const RESERVA = `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, huesped_id, politica)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`;
const reserva = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    empresa: empresaId,
    sede: centro,
    id: randomUUID(),
    numero: 5000,
    tipo: mio.tipoId,
    personas: 2,
    huesped: null,
    politica: 1,
    ...cambios,
  });
const NOCHE = `INSERT INTO public.noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
               VALUES ($1, $2, $3, $4, $5)`;

describe('permisos', () => {
  it('cambiar, borrar, vaciar, bloquear o quitar la protección: sin permiso para ningún rol', () =>
    sinVender(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const tabla of TABLAS)
          for (const sql of [
            `UPDATE public.${tabla} SET sede_id = sede_id`,
            tabla === 'reservas'
              ? 'UPDATE public.reservas SET huesped_id = NULL'
              : 'UPDATE public.noches_reserva SET precio = 1000',
            // La API quita noches por venir al cambiar las fechas (#85): cambios-base.ataque lo ataca.
            ...(rol === 'gesthor_app' && tabla === 'noches_reserva'
              ? []
              : [`DELETE FROM public.${tabla}`]),
            `TRUNCATE public.${tabla} CASCADE`,
            `SELECT 1 FROM public.${tabla} FOR UPDATE`,
            `SELECT 1 FROM public.${tabla} FOR SHARE`,
            `ALTER TABLE public.${tabla} DISABLE ROW LEVEL SECURITY`,
            `DROP POLICY aislamiento ON public.${tabla}`,
            `DROP TABLE public.${tabla} CASCADE`,
            'SELECT public.sede_sin_noches_vendidas()',
          ])
            expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
    }));

  it('repetir la llave no sirve para cambiar lo guardado', () =>
    sinVender(async () => {
      const cola = ' ON CONFLICT (empresa_id, id) DO UPDATE SET personas = 1';
      expect(await resultadoSql(enCentro, RESERVA + cola, reserva({ id: mia }))).toBe(SIN_PERMISO);
      const precio = `${NOCHE} ON CONFLICT (empresa_id, sede_id, reserva_id, fecha) DO UPDATE SET precio = 1000`;
      const valores = [empresaId, centro, mia, dia(10), '1000'];
      expect(await resultadoSql(enCentro, precio, valores)).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, NOCHE, valores)).toBe(REPETIDO);
    }));

  it('los demás roles ni leen ni insertan', () =>
    sinVender(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        for (const tabla of TABLAS)
          expect(await resultadoSql(enCentro, `TABLE public.${tabla}`, [], rol)).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, RESERVA, reserva(), rol)).toBe(SIN_PERMISO);
      }
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee solo lo suyo y sin contexto nada', async () => {
    for (const [tabla, porReserva] of [
      ['reservas', 1],
      ['noches_reserva', 2],
    ] as const) {
      const leer = `SELECT 1 FROM public.${tabla}`;
      for (const [contexto, cuantas] of [
        [{}, 0],
        [{ empresaId }, 0],
        [enCentro, 1],
        [{ ...enCentro, sedes: [centro, playa] }, 2],
        [deB, 1],
        [{ empresaId, activa: hotelB.sedeId }, 0],
        [{ empresaId: hotelB.empresaId, activa: centro }, 0],
        [{ empresaId, activa: centro, sedes: [centro, hotelB.sedeId] }, 1],
      ] as const)
        expect(await resultadoSql(contexto, leer), `${tabla} ${JSON.stringify(contexto)}`).toBe(
          cuantas * porReserva,
        );
    }
  });

  it('insertar en otra sede, otra empresa o sin contexto: RLS lo impide', () =>
    sinVender(async () => {
      const ambas = { ...enCentro, sedes: [centro, playa] };
      const enPlaya = { sede: playa, tipo: vecino.tipoId };
      const enB = { empresa: hotelB.empresaId, sede: hotelB.sedeId, tipo: ajeno.tipoId };
      for (const [contexto, cambios] of [
        [ambas, enPlaya],
        [enCentro, enPlaya],
        [enCentro, enB],
        [{}, {}],
        [{ sedes: [centro] }, {}],
      ] as const)
        expect(await resultadoSql(contexto, RESERVA, reserva(cambios))).toBe(SIN_PERMISO);
      for (const [contexto, valores] of [
        [ambas, [empresaId, playa, deVecino]],
        [enCentro, [hotelB.empresaId, hotelB.sedeId, deAjeno]],
        [{}, [empresaId, centro, mia]],
      ] as const)
        expect(await resultadoSql(contexto, NOCHE, [...valores, dia(50), '1000'])).toBe(
          SIN_PERMISO,
        );
    }));

  it('apuntar a un tipo, huésped, política o reserva de otra sede o empresa: la llave lo impide', () =>
    sinVender(async () => {
      for (const cambios of [
        { tipo: vecino.tipoId },
        { tipo: ajeno.tipoId },
        { tipo: randomUUID() },
        { huesped: hotelA.miembroId },
        { politica: 99 },
      ])
        expect(await resultadoSql(enCentro, RESERVA, reserva(cambios))).toBe(SIN_LLAVE);
      for (const id of [deVecino, deAjeno, randomUUID()]) {
        const valores = [empresaId, centro, id, dia(50), '1000'];
        expect(await resultadoSql(enCentro, NOCHE, valores)).toBe(SIN_LLAVE);
      }
    }));

  it('números, personas y precios fuera de rango, o un número repetido: la base los rechaza', () =>
    sinVender(async () => {
      for (const cambios of [{ numero: 1000 }, { numero: -1 }, { personas: 0 }, { personas: 21 }])
        expect(await resultadoSql(enCentro, RESERVA, reserva(cambios))).toBe(FUERA_DE_RANGO);
      expect(await resultadoSql(enCentro, RESERVA, reserva({ numero: 1001 }))).toBe(REPETIDO);
      for (const precio of ['0', '-1000', '999', '1000.50', '2020000001', 'NaN']) {
        const valores = [empresaId, centro, mia, dia(50), precio];
        expect(await resultadoSql(enCentro, NOCHE, valores), precio).toBe(FUERA_DE_RANGO);
      }
    }));
});

describe('disparador: una sede con noches vendidas no se apaga', () => {
  it('desde cualquier contexto o search_path de la empresa; desde otra ni la ve', async () => {
    const APAGAR = "UPDATE public.sedes SET estado = 'inactiva' WHERE id = $1";
    for (const contexto of [enCentro, { empresaId }, { empresaId, activa: playa }])
      expect(await resultadoSql(contexto, APAGAR, [centro])).toBe(SIN_LLAVE);
    for (const contexto of [{}, deB])
      expect(await resultadoSql(contexto, APAGAR, [centro])).toBe(0);
    for (const camino of ['pg_temp, public', "''", 'plataforma']) {
      const intento = comoRol(enCentro, async (c) => {
        await c.query(`SET LOCAL search_path = ${camino}`);
        return c.query(APAGAR, [centro]);
      });
      await expect(intento, camino).rejects.toMatchObject({ code: SIN_LLAVE });
    }
    for (const sql of [
      'ALTER TABLE public.sedes DISABLE TRIGGER sede_sin_noches_vendidas',
      'DROP TRIGGER sede_sin_noches_vendidas ON public.sedes',
    ])
      expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
    expect([await estadoEnBase(centro), await estadoEnBase(playa)]).toEqual(['activa', 'activa']);
  });

  it('no deja abierta otra sede: el contexto queda como estaba después de apagar una sin ventas', async () => {
    const contexto = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
    const sedes = await comoRol(contexto, async (c) => {
      await c.query("UPDATE public.sedes SET estado = 'inactiva' WHERE id = $1", [
        hotelB.sedeSinRol,
      ]);
      const { rows } = await c.query<{ s: string }>("SELECT current_setting('app.sedes') AS s");
      return rows[0]!.s;
    });
    expect(sedes).toBe(hotelB.sedeId);
  });
});
