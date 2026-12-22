import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, inject } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import type { Llamar } from './apoyo-invitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al inventario de la sede (#65, #187): cuerpos legítimos, siembra y foto de la base. */
export const HABITACIONES = '/api/v1/habitaciones';
export const PISOS = '/api/v1/pisos';
export const TIPOS = '/api/v1/tipos-habitacion';

/** Nada de SQL, nombres de restricciones, rutas internas ni pilas, en una respuesta o en el registro. */
export const FUGA =
  /at \S+ \(|node_modules|\/dist\/|SELECT |INSERT INTO|UPDATE \w+ SET|DELETE FROM|violates|_pkey|nombre_unico|numero_unico|DrizzleQueryError|Failed query/;

export const tipo = (cambios: Record<string, unknown> = {}) => ({
  tipoId: randomUUID() as string,
  nombre: `Tipo ${randomUUID().slice(0, 8)}`,
  capacidad: 2,
  camas: { doble: 1 },
  amenidades: ['vista'],
  ...cambios,
});

interface Lote {
  readonly tipoId: string;
  readonly piso: unknown;
  readonly habitaciones: { habitacionId: string; numero: unknown }[];
}
export const lote = (tipoId: string, numeros: readonly unknown[], piso: unknown = null): Lote => ({
  tipoId,
  piso,
  habitaciones: numeros.map((numero) => ({ habitacionId: randomUUID(), numero })),
});

export const pisoNuevo = (nombre = `Piso ${randomUUID().slice(0, 8)}`) => ({
  pisoId: randomUUID(),
  nombre,
});

export type Sembrado = Readonly<Record<'tipoId' | 'pisoId' | 'habitacionId', string>>;

/** Un tipo, un piso y una habitación reales, creados por la API en la sede de quien llama. */
export async function sembrar(llamar: Llamar, numero = '101'): Promise<Sembrado> {
  const t = tipo();
  const piso = pisoNuevo();
  const l = lote(t.tipoId, [numero], piso);
  expect((await llamar('POST', TIPOS, t)).estado).toBe(201);
  const r = await llamar('POST', HABITACIONES, l);
  expect(r.estado, r.texto).toBe(201);
  return {
    tipoId: t.tipoId,
    pisoId: piso.pisoId,
    habitacionId: l.habitaciones[0]!.habitacionId,
  };
}

/** SQL directo como superusuario (sin RLS). */
export async function consultar<T extends object>(sql: string, valores: unknown[]): Promise<T[]> {
  const admin = conectarBasePrueba();
  try {
    return (await admin.pool.query<T>(sql, valores)).rows;
  } finally {
    await admin.pool.end();
  }
}

/** Todo el inventario de una empresa como superusuario (sin RLS), para comparar antes y después de atacar. */
export async function foto(empresaId: string): Promise<unknown> {
  const filas = (tabla: string) =>
    `(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM ${tabla} t WHERE empresa_id = $1) AS ${tabla}`;
  const tablas = ['pisos', 'tipos_habitacion', 'habitaciones'].map(filas).join(', ');
  return (await consultar(`SELECT ${tablas}`, [empresaId]))[0];
}

export async function cuantas(tabla: 'pisos' | 'tipos_habitacion' | 'habitaciones', sede: string) {
  const sql = `SELECT count(*)::int AS n FROM ${tabla} WHERE sede_id = $1`;
  return (await consultar<{ n: number }>(sql, [sede]))[0]!.n;
}

/** Cuántos eventos de auditoría de la empresa mencionan ese id. */
export async function eventosDe(empresaId: string, id: string): Promise<string[]> {
  const filas = await consultar<{ tipo: string }>(
    'SELECT tipo FROM plataforma.outbox WHERE empresa_id = $1 AND carga::text LIKE $2 ORDER BY tipo',
    [empresaId, `%${id}%`],
  );
  return filas.map((f) => f.tipo);
}

/** Siembra directo en la base para llegar cerca de un tope sin cientos de llamadas. */
export async function rellenar(empresa: string, sede: string, tipoId: string, n: Topes) {
  const serie = 'generate_series(1, $3::int) g';
  await consultar(
    `INSERT INTO pisos SELECT $1::uuid, $2::uuid, gen_random_uuid(), 'Relleno ' || g FROM ${serie}`,
    [empresa, sede, n.pisos ?? 0],
  );
  await consultar(
    `INSERT INTO tipos_habitacion SELECT $1::uuid, $2::uuid, gen_random_uuid(), 'Relleno ' || g, 2, '{"doble":1}', '{}'
       FROM ${serie}`,
    [empresa, sede, n.tipos ?? 0],
  );
  await consultar(
    `INSERT INTO habitaciones SELECT $1::uuid, $2::uuid, gen_random_uuid(), 'R' || g, $4::uuid, NULL FROM ${serie}`,
    [empresa, sede, n.habitaciones ?? 0, tipoId],
  );
}
interface Topes {
  readonly pisos?: number;
  readonly tipos?: number;
  readonly habitaciones?: number;
}

/** Lo que registró la API desde que se tomó la marca. */
export const registroDesde = (marca = 0): string =>
  readFileSync(inject('entorno').registro, 'utf8').slice(marca);

/** Un rechazo limpio: 4xx esperado y nada interno en el texto. */
export function limpio(r: Respuesta, estado: number, muestra: string): void {
  expect(r.estado, `${muestra} → ${r.texto.slice(0, 200)}`).toBe(estado);
  expect(r.texto, muestra).not.toMatch(FUGA);
}
export const estados = (rs: readonly Respuesta[]): Record<number, number> =>
  rs.reduce<Record<number, number>>((n, r) => ({ ...n, [r.estado]: (n[r.estado] ?? 0) + 1 }), {});
