import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  comoRol,
  dia,
  fotoReservas,
  resultadoSql,
  tipoCon,
  type TipoSembrado,
  vender,
} from './apoyo-disponibilidad';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#73): qué deja hacer la base sobre estadías y su disparador. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
let mio: TipoSembrado;
let vecino: TipoSembrado;
let ajeno: TipoSembrado;

usarIpsDesde(145);
beforeAll(async () => {
  await restaurarHoteles();
  mio = await tipoCon(await como('dueno'), 2);
  vecino = await tipoCon(await como('dueno', 'hotelA', playa), 2);
  ajeno = await tipoCon(await como('dueno', 'hotelB'), 2);
  await vender({ empresaId, sedeId: centro }, mio.ids[0]!);
  await vender({ empresaId, sedeId: playa }, vecino.ids[0]!);
  await vender({ empresaId: hotelB.empresaId, sedeId: hotelB.sedeId }, ajeno.ids[0]!);
});
afterAll(restaurarHoteles);

const INSERTAR = `INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
                  VALUES ($1, $2, $3, $4, $5, $6, $3)`;
const fila = (empresa: string, sede: string, habitacion: string, desde = 40, hasta = 41) => [
  empresa,
  sede,
  randomUUID(),
  habitacion,
  dia(desde),
  dia(hasta),
];
const APAGAR = "UPDATE public.habitaciones SET estado = 'inactiva' WHERE id = $1";

/** Nada de lo que intente `trabajo` puede cambiar la base. */
async function intacta(trabajo: () => Promise<void>): Promise<void> {
  const antes = await fotoReservas();
  await trabajo();
  expect(await fotoReservas()).toEqual(antes);
}

describe('estadías: permisos de la base', () => {
  it('cambiar, borrar, vaciar o bloquear: sin permiso, para todos los roles', () =>
    intacta(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        for (const sql of [
          // Cambiar las fechas sí puede la API (#85): cambios-base.ataque lo ataca.
          ...(rol === 'gesthor_app' ? [] : ["UPDATE public.estadias SET salida = '2100-01-01'"]),
          'UPDATE public.estadias SET sede_id = sede_id',
          'DELETE FROM public.estadias',
          'TRUNCATE public.estadias',
          // La API sí: puede soltar una estadía al cancelar (#95), y nada más.
          ...(rol === 'gesthor_app' ? [] : ['SELECT 1 FROM public.estadias FOR UPDATE']),
          'ALTER TABLE public.estadias DISABLE ROW LEVEL SECURITY',
          'DROP TABLE public.estadias',
          'SELECT public.habitacion_sin_noches_vendidas()',
        ]) {
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
        }
      }
      const upsert = `${INSERTAR} ON CONFLICT (empresa_id, id) DO UPDATE SET sede_id = excluded.sede_id`;
      const valores = fila(empresaId, centro, mio.ids[0]!);
      expect(await resultadoSql(enCentro, upsert, valores)).toBe(SIN_PERMISO);
    }));

  it('solo la API lee e inserta estadías; los demás roles no', () =>
    intacta(async () => {
      const valores = fila(empresaId, centro, mio.ids[1]!);
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        expect(await resultadoSql(enCentro, 'TABLE public.estadias', [], rol)).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, INSERTAR, valores, rol)).toBe(SIN_PERMISO);
      }
    }));

  it('cada contexto lee solo lo suyo y sin contexto no se lee nada', async () => {
    const LEER = 'SELECT 1 FROM public.estadias';
    expect(await resultadoSql({}, LEER)).toBe(0);
    expect(await resultadoSql(enCentro, LEER)).toBe(1);
    expect(await resultadoSql({ empresaId, activa: centro, sedes: [centro, playa] }, LEER)).toBe(2);
    expect(await resultadoSql({ empresaId, activa: hotelB.sedeId }, LEER)).toBe(0);
    expect(await resultadoSql({ empresaId: hotelB.empresaId, activa: centro }, LEER)).toBe(0);
  });
});

describe('estadías: insertar donde no toca', () => {
  it('en otra sede, otra empresa o sin contexto: RLS lo impide', () =>
    intacta(async () => {
      const ambas = { ...enCentro, sedes: [centro, playa] };
      for (const [contexto, valores] of [
        [ambas, fila(empresaId, playa, vecino.ids[1]!)],
        [enCentro, fila(hotelB.empresaId, hotelB.sedeId, ajeno.ids[1]!)],
        [enCentro, fila(hotelB.empresaId, centro, ajeno.ids[1]!)],
        [{}, fila(empresaId, centro, mio.ids[1]!)],
        [{ sedes: [centro] }, fila(empresaId, centro, mio.ids[1]!)],
        // Con noches ya vendidas: responde lo mismo, así que no revela que están ocupadas.
        [enCentro, fila(hotelB.empresaId, hotelB.sedeId, ajeno.ids[0]!, 10, 12)],
      ] as const) {
        expect(await resultadoSql(contexto, INSERTAR, [...valores])).toBe(SIN_PERMISO);
      }
    }));

  it('con una habitación de otra sede, de otra empresa o inventada: la llave lo impide', () =>
    intacta(async () => {
      for (const id of [vecino.ids[1]!, ajeno.ids[1]!, ajeno.ids[0]!, randomUUID()]) {
        const valores = fila(empresaId, centro, id, 10, 12);
        expect(await resultadoSql(enCentro, INSERTAR, valores)).toBe(SIN_LLAVE);
      }
    }));

  it('no se distingue si una habitación de otra sede está ocupada', () =>
    intacta(async () => {
      const probar = (id: string) =>
        resultadoSql(enCentro, INSERTAR, fila(empresaId, centro, id, 10, 12));
      expect(await probar(vecino.ids[0]!)).toBe(await probar(vecino.ids[1]!));
    }));
});

describe('disparador: no se desactiva lo vendido', () => {
  it('con cualquier search_path, sin contexto o con el de otra sede: sigue activa', () =>
    intacta(async () => {
      const vendida = [mio.ids[0]!];
      for (const camino of ['pg_temp, public', 'pg_temp', "''", 'plataforma']) {
        const conCamino = comoRol(enCentro, async (c) => {
          await c.query(`SET LOCAL search_path = ${camino}`);
          return c.query(APAGAR, vendida);
        });
        await expect(conCamino, camino).rejects.toMatchObject({
          code: '23503',
          constraint: 'habitaciones_con_noches_vendidas',
        });
      }
      const MERGE = `MERGE INTO public.habitaciones h USING (SELECT $1::uuid AS id) x ON h.id = x.id
                     WHEN MATCHED THEN UPDATE SET estado = 'inactiva'`;
      expect(await resultadoSql(enCentro, MERGE, vendida)).toBe(SIN_LLAVE);
      for (const contexto of [
        {},
        { empresaId },
        { empresaId, activa: playa },
        { empresaId, activa: playa, sedes: [centro, playa] },
        { empresaId, activa: centro, sedes: [playa] },
        { empresaId: hotelB.empresaId, activa: centro },
      ]) {
        expect(await resultadoSql(contexto, APAGAR, vendida), JSON.stringify(contexto)).toBe(0);
      }
    }));

  it('no se tapa con tablas o tipos temporales ni se apaga', () =>
    intacta(async () => {
      for (const sql of [
        'CREATE TEMP TABLE estadias (LIKE public.estadias)',
        'CREATE TEMP VIEW estadias AS SELECT 1',
        'CREATE DOMAIN pg_temp.date AS pg_catalog.date',
        'CREATE TABLE public.falsa (id int)',
        'CREATE SCHEMA falso',
        'ALTER TABLE public.habitaciones DISABLE TRIGGER habitacion_sin_noches_vendidas',
        'DROP TRIGGER habitacion_sin_noches_vendidas ON public.habitaciones',
        "SET LOCAL session_replication_role = 'replica'",
      ]) {
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
      }
    }));
});
