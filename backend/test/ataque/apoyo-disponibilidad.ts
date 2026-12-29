import { randomUUID } from 'node:crypto';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import type { PoolClient } from 'pg';
import { expect, inject } from 'vitest';
import { correrEstadias, SEMBRAR_ESTADIA } from '../integracion/rls/sembrar-estadia';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { consultar, HABITACIONES, limpio, lote, tipo, TIPOS } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la disponibilidad (#73): estadías sembradas en la base. */
export const DISPONIBILIDAD = '/api/v1/disponibilidad';

/** Tablas, restricciones y el disparador de reservas: ni en una respuesta ni en el registro. */
export const FUGA_RESERVAS =
  /estadias|noches_reserva|reservas_|sede_sin_noches|habitacion_sin_noches|con_noches_vendidas|noches vendidas|ocupadas|exclusion constraint|\b23P01\b|\b23503\b|daterange|plpgsql/;

const HOY = fechaEn(new Date(), 'America/Bogota');
export const dia = (n: number): string => sumarDias(HOY, n);
export const buscar = (entrada: string, salida: string): string =>
  `${DISPONIBILIDAD}?${new URLSearchParams({ entrada, salida, personas: '1' }).toString()}`;
export const enDias = (desde = 10, hasta = 12): string => buscar(dia(desde), dia(hasta));

export interface Sede {
  readonly empresaId: string;
  readonly sedeId: string;
}
export interface TipoSembrado {
  readonly tipoId: string;
  readonly nombre: string;
  readonly ids: readonly string[];
}

/** Un tipo con `n` habitaciones activas, por la API; se le pueden fijar los ids para repetirlos en otro hotel. */
export async function tipoCon(
  llamar: Llamar,
  n: number,
  igualA?: TipoSembrado,
): Promise<TipoSembrado> {
  const t = tipo(igualA ? { tipoId: igualA.tipoId } : {});
  const prefijo = randomUUID().slice(0, 6).toUpperCase();
  const l = lote(
    t.tipoId,
    Array.from({ length: n }, (_, i) => `${prefijo}-${10 + i}`),
  );
  l.habitaciones.forEach((h, i) => (h.habitacionId = igualA?.ids[i] ?? h.habitacionId));
  for (const [ruta, cuerpo] of [
    [TIPOS, t],
    [HABITACIONES, l],
  ] as const) {
    const r = await llamar('POST', ruta, cuerpo);
    expect(r.estado, r.texto).toBe(201);
  }
  return { tipoId: t.tipoId, nombre: t.nombre, ids: l.habitaciones.map((h) => h.habitacionId) };
}

/** Vende noches directo en la base, como superusuario, y devuelve el id de la estadía. */
export async function vender(de: Sede, habitacionId: string, desde = 10, hasta = 12) {
  const [estadia] = await consultar<{ id: string }>(SEMBRAR_ESTADIA, [
    de.empresaId,
    habitacionId,
    dia(desde),
    dia(hasta),
  ]);
  return estadia!.id;
}

/** Corre todas las ventas de la sede a otras noches, como superusuario. */
export const moverVentas = (sedeId: string, desde: number, hasta: number) =>
  consultar(correrEstadias('sede_id'), [sedeId, dia(desde), dia(hasta)]);

/** Todas las estadías y el estado de las habitaciones de los dos hoteles, para comparar antes y después. */
export const fotoReservas = (): Promise<object[]> => {
  const { hotelA, hotelB } = inject('entorno');
  return consultar(
    `SELECT 'e' AS t, to_jsonb(e)::text AS fila FROM estadias e WHERE empresa_id = ANY($1)
      UNION ALL SELECT 'h', to_jsonb(h)::text FROM habitaciones h WHERE empresa_id = ANY($1) ORDER BY 1, 2`,
    [[hotelA.empresaId, hotelB.empresaId]],
  );
};

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_RESERVAS);
}

/** Lo que responde la API, como mapa tipo → libres. */
export const libres = (r: Respuesta): Record<string, number> =>
  Object.fromEntries(
    ((r.json?.tipos ?? []) as { tipoId: string; libres: number }[]).map((t) => [
      t.tipoId,
      t.libres,
    ]),
  );

interface ContextoSql {
  readonly empresaId?: string;
  readonly activa?: string;
  readonly sedes?: readonly string[];
  /** Quién escribe, para las tablas que lo anotan. */
  readonly usuario?: string;
}

/** Corre `trabajo` en una transacción como el rol indicado, con el contexto que elija el atacante. */
export async function comoRol<T>(
  { empresaId = '', activa = '', sedes = activa ? [activa] : [], usuario = '' }: ContextoSql,
  trabajo: (cliente: PoolClient) => Promise<T>,
  rol = 'gesthor_app',
): Promise<T> {
  const conexion = conectarComoApp(rol);
  const cliente = await conexion.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.empresa_id', $1, true), set_config('app.sede_id', $2, true),
              set_config('app.sedes', $3, true), set_config('app.usuario_id', $4, true)`,
      [empresaId, activa, sedes.join(','), usuario],
    );
    const valor = await trabajo(cliente);
    await cliente.query('COMMIT');
    return valor;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
    await conexion.pool.end();
  }
}

/** El código de error de PostgreSQL con que se rechaza, o las filas que tocó. */
export const resultadoSql = (
  contexto: ContextoSql,
  sql: string,
  valores: unknown[] = [],
  rol?: string,
): Promise<string | number | null> =>
  comoRol(contexto, async (c) => (await c.query(sql, valores)).rowCount, rol).catch(
    (e: { code?: string }) => e.code ?? 'sin código',
  );
