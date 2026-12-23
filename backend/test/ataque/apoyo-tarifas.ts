import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { consultar, limpio, tipo, TIPOS } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { como } from './apoyo-sedes';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a tarifas y temporadas (#71): cuerpos legítimos, siembra y foto de la base. */
export const TARIFAS = '/api/v1/tarifas';
export const TEMPORADAS = '/api/v1/temporadas';

/** Tablas y restricciones de tarifas: ni en una respuesta ni en el registro. */
export const FUGA_TARIFAS =
  /tarifas_base|precios_temporada|temporadas_(sin_cruces|pkey|fechas|de_sede)|exclusion constraint|\b23P01\b|numeric\(/;

export const precios = (tipoId: string, precio: unknown = '180000') => [{ tipoId, precio }];

export const temporada = (tipoId: string, cambios: Record<string, unknown> = {}) => ({
  temporadaId: randomUUID() as string,
  nombre: 'Fin de año',
  desde: '2027-12-15',
  hasta: '2028-01-15',
  precios: precios(tipoId, '250000'),
  ...cambios,
});

export type TarifaSembrada = Readonly<Record<'tipoId' | 'temporadaId', string>>;

export async function tipoNuevo(llamar: Llamar): Promise<string> {
  const t = tipo();
  const r = await llamar('POST', TIPOS, t);
  expect(r.estado, r.texto).toBe(201);
  return t.tipoId;
}

/** Un tipo con precio base y una temporada con precio, creados por la API en la sede de quien llama. */
export async function sembrarTarifa(llamar: Llamar): Promise<TarifaSembrada> {
  const tipoId = await tipoNuevo(llamar);
  const t = temporada(tipoId);
  const base = await llamar('PATCH', TARIFAS, { precios: precios(tipoId) });
  expect(base.estado, base.texto).toBe(200);
  const r = await llamar('POST', TEMPORADAS, t);
  expect(r.estado, r.texto).toBe(201);
  return { tipoId, temporadaId: t.temporadaId };
}

/** Todas las tarifas de una empresa como superusuario, para comparar antes y después de atacar. */
export async function fotoTarifas(empresaId: string): Promise<unknown> {
  const filas = ['tarifas_base', 'temporadas', 'precios_temporada'].map(
    (tabla) =>
      `(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]')
          FROM ${tabla} t WHERE empresa_id = $1) AS ${tabla}`,
  );
  return (await consultar(`SELECT ${filas.join(', ')}`, [empresaId]))[0];
}

/** Siembra `n` temporadas de una noche, desde 2040, sin llamar a la API. */
export const rellenarTemporadas = (empresaId: string, sedeId: string, n: number) =>
  consultar(
    `INSERT INTO temporadas (empresa_id, sede_id, id, nombre, desde, hasta)
       SELECT $1::uuid, $2::uuid, gen_random_uuid(), 'Relleno ' || g, DATE '2040-01-01' + g, DATE '2040-01-01' + g
         FROM generate_series(1, $3::int) g`,
    [empresaId, sedeId, n],
  );

export async function contar(
  tabla: 'temporadas' | 'precios_temporada' | 'tarifas_base',
  sede: string,
) {
  const sql = `SELECT count(*)::int AS n FROM ${tabla} WHERE sede_id = $1`;
  return (await consultar<{ n: number }>(sql, [sede]))[0]!.n;
}

/** Rechazo o éxito con el estado esperado y sin nada interno, tampoco de tarifas. */
export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_TARIFAS);
}

/** El cuerpo del error, para comparar que dos rechazos sean idénticos. */
export const cuerpoDe = (r: Respuesta): unknown => JSON.parse(r.texto || 'null');

export type Peticion = [metodo: string, ruta: string, cuerpo: unknown];

/** Una temporada que solo puede fallar por lo que se le cambia: sus fechas están libres. */
export const libre = (tipoId: string, cambios: Record<string, unknown> = {}) =>
  temporada(tipoId, { desde: '2035-01-01', hasta: '2035-01-05', ...cambios });

/** La misma lista de precios en las tres rutas que la reciben. */
export const conPrecios = ({ tipoId, temporadaId }: TarifaSembrada, lista: unknown): Peticion[] => [
  ['PATCH', TARIFAS, { precios: lista }],
  ['POST', TEMPORADAS, libre(tipoId, { precios: lista })],
  ['PATCH', `${TEMPORADAS}/${temporadaId}`, { precios: lista }],
];

/** Todas dan 400 limpio al administrador del hotel A y la base queda igual. */
export async function rechazados(peticiones: readonly Peticion[]): Promise<void> {
  const { empresaId } = inject('entorno').hotelA;
  const antes = await fotoTarifas(empresaId);
  // En tandas y cambiando de IP: la batería es larga y no debe chocar con el limitador.
  for (let i = 0; i < peticiones.length; i += 10) {
    const llamar = await como('administrador');
    const tanda = peticiones.slice(i, i + 10);
    const rs = await Promise.all(tanda.map((p) => llamar(...p)));
    rs.forEach((r, j) => sinFuga(r, 400, JSON.stringify(tanda[j]).slice(0, 220)));
  }
  expect(await fotoTarifas(empresaId)).toEqual(antes);
}
