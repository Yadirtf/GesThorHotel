import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { registroDesde } from './apoyo-habitaciones';
import { distinta, fotoPoliticas, FUGA_POLITICAS, POLITICAS, sinFuga } from './apoyo-politicas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la base robadas (#70): qué deja hacer cada rol sobre las políticas guardadas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const [SIN_PERMISO, REPETIDA, SIN_CUMPLIR, NULA] = ['42501', '23505', '23514', '23502'];
const ROLES = ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'];
const marca = registroDesde().length;

usarIpsDesde(98);
beforeEach(async () => {
  await restaurarHoteles();
  for (const llamar of [
    await como('dueno'),
    await como('dueno', 'hotelA', playa),
    await como('dueno', 'hotelB'),
  ]) {
    sinFuga(await llamar('PUT', POLITICAS, distinta(1)), 200, 'siembra');
  }
});
afterAll(restaurarHoteles);

const INSERTAR = `INSERT INTO public.politicas_sede VALUES ($1, $2, $3, $4, $5, $6, $7, false)`;
const fila = (empresa: string, sede: string, numero: number | null, otros: unknown[] = []) => {
  const base: unknown[] = ['15:00', '12:00', null, true];
  return [empresa, sede, numero, ...base.map((v, i) => (i in otros ? otros[i] : v))];
};

/** Nada de lo que intente `trabajo` puede cambiar la base. */
async function intacta(trabajo: () => Promise<void>): Promise<void> {
  const antes = await fotoPoliticas();
  await trabajo();
  expect(await fotoPoliticas()).toEqual(antes);
}

describe('políticas: permisos de la base', () => {
  it('editar, borrar, vaciar, bloquear o apagar el aislamiento: ningún rol puede', () =>
    intacta(async () => {
      for (const rol of ROLES) {
        for (const sql of [
          'UPDATE public.politicas_sede SET recibe_mascotas = true',
          'UPDATE public.politicas_sede SET numero = numero + 1',
          'DELETE FROM public.politicas_sede',
          'TRUNCATE public.politicas_sede',
          'SELECT 1 FROM public.politicas_sede FOR UPDATE',
          'SELECT 1 FROM public.politicas_sede FOR KEY SHARE',
          'ALTER TABLE public.politicas_sede DISABLE ROW LEVEL SECURITY',
          'ALTER TABLE public.politicas_sede DROP CONSTRAINT politicas_sede_horas',
          'DROP POLICY aislamiento ON public.politicas_sede',
          'CREATE POLICY abierta ON public.politicas_sede USING (true)',
          'DROP TABLE public.politicas_sede',
          `MERGE INTO public.politicas_sede p USING (SELECT 1) x ON true WHEN MATCHED THEN DELETE`,
        ]) {
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
        }
      }
      const upsert = `${INSERTAR} ON CONFLICT (empresa_id, sede_id, numero) DO UPDATE SET recibe_ninos = false`;
      expect(await resultadoSql(enCentro, upsert, fila(empresaId, centro, 1))).toBe(SIN_PERMISO);
    }));

  it('worker, lectura y sesión no leen ni insertan', () =>
    intacta(async () => {
      for (const rol of ROLES.slice(1)) {
        const leer = await resultadoSql(enCentro, 'TABLE public.politicas_sede', [], rol);
        const poner = await resultadoSql(enCentro, INSERTAR, fila(empresaId, centro, 2), rol);
        expect([leer, poner], rol).toEqual([SIN_PERMISO, SIN_PERMISO]);
      }
    }));

  it('la API lee solo lo de su contexto; cruzado o sin él, nada', async () => {
    const leer = (contexto: Parameters<typeof resultadoSql>[0]) =>
      resultadoSql(contexto, 'SELECT 1 FROM public.politicas_sede');
    expect(await leer({})).toBe(0);
    expect(await leer({ empresaId })).toBe(0);
    expect(await leer(enCentro)).toBe(1);
    expect(await leer({ empresaId, activa: hotelB.sedeId })).toBe(0);
    expect(await leer({ empresaId: hotelB.empresaId, activa: centro })).toBe(0);
  });
});

describe('políticas: insertar por fuera de la API', () => {
  it('en otra sede, otra empresa o sin contexto: RLS lo impide, exista o no el número', () =>
    intacta(async () => {
      const ambas = { ...enCentro, sedes: [centro, playa] };
      for (const numero of [1, 2]) {
        for (const [contexto, valores] of [
          [ambas, fila(empresaId, playa, numero)],
          [enCentro, fila(empresaId, playa, numero)],
          [enCentro, fila(hotelB.empresaId, hotelB.sedeId, numero)],
          [enCentro, fila(hotelB.empresaId, centro, numero)],
          [enCentro, fila(empresaId, hotelB.sedeId, numero)],
          [{}, fila(empresaId, centro, numero)],
          [{ empresaId }, fila(empresaId, centro, numero)],
        ] as const) {
          expect(await resultadoSql(contexto, INSERTAR, [...valores])).toBe(SIN_PERMISO);
        }
      }
    }));

  it('números repetidos, cero, negativos o nulos y valores imposibles: la base los rechaza', () =>
    intacta(async () => {
      for (const [numero, otros, esperado] of [
        [1, [], REPETIDA],
        [0, [], SIN_CUMPLIR],
        [-1, [], SIN_CUMPLIR],
        [null, [], NULA],
        [2, ['12:00', '13:00'], SIN_CUMPLIR],
        [2, ['24:00', '12:00'], SIN_CUMPLIR],
        [2, ['15:30', '12:00'], SIN_CUMPLIR],
        [2, ['15:00', '12:00', 2], SIN_CUMPLIR],
        [2, ['15:00', '12:00', -1], SIN_CUMPLIR],
        [2, [null], NULA],
        [2, ['15:00', '12:00', null, null], NULA],
      ] as const) {
        const r = await resultadoSql(
          enCentro,
          INSERTAR,
          fila(empresaId, centro, numero, [...otros]),
        );
        expect(r, `${numero} ${JSON.stringify(otros)}`).toBe(esperado);
      }
    }));

  it('con el último número posible sembrado, la API lo lee y rechaza limpio: nunca un 500', async () => {
    const ULTIMO = 2_147_483_647;
    // La API solo inserta el siguiente; con sus credenciales la base acepta saltar. La sede queda sin poder cambiar.
    await comoRol(enCentro, (c) => c.query(INSERTAR, fila(empresaId, centro, ULTIMO)));
    const llamar = await como('dueno');
    expect((await llamar('GET', POLITICAS)).json?.version).toBe(ULTIMO);
    sinFuga(await llamar('PUT', POLITICAS, distinta(7, ULTIMO)), 400, 'último');
    sinFuga(await llamar('PUT', POLITICAS, distinta(7, ULTIMO - 1)), 409, 'penúltimo');
    sinFuga(await llamar('PUT', POLITICAS, distinta(7, 1)), 409, 'vieja');
    // Las otras sedes no se afectan.
    const otra = await como('dueno', 'hotelA', playa);
    sinFuga(await otra('PUT', POLITICAS, distinta(7, 1)), 200, 'otra sede');
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA_POLITICAS);
    expect(registro).not.toMatch(/"level":(50|60)/);
  });
});
