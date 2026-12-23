import { sql } from 'drizzle-orm';
import { inject } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { consultar } from './apoyo-habitaciones';
import { ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques al registro de actividad (#67): pedirlo, sembrarlo y leerlo sin RLS. */
export const AUDITORIA = '/api/v1/auditoria';
type Hotel = 'hotelA' | 'hotelB';

/** Tablas, columnas y disparadores del registro: ni en una respuesta ni en los logs. */
export const FUGA_AUDITORIA =
  /auditoria_|auditar_|empresa_id|usuario_id|usuarioId|cuentaId|ocurrido_en|out of range|\b22008\b|22P0/;

/** Hoy en Colombia, que es como la API entiende los días. */
export const hoy = (): string => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);

export interface Movimiento {
  readonly id: string;
  readonly ocurridoEn: string;
  readonly tipo: string;
  readonly autor: { readonly miembroId: string; readonly nombre: string } | null;
  readonly sede: string | null;
  readonly dispositivo: string | null;
  readonly detalle: { readonly huespedId: string | null; readonly referencia: string | null };
}
export const movimientosDe = (r: Respuesta) => (r.json?.movimientos ?? []) as Movimiento[];

/** La consulta cruda, para mandar parámetros repetidos o rotos. */
export const conHoy = (resto = ''): string =>
  `${AUDITORIA}?desde=${hoy()}&hasta=${hoy()}${resto && `&${resto}`}`;

export const cursor = (contenido: unknown): string =>
  Buffer.from(typeof contenido === 'string' ? contenido : JSON.stringify(contenido)).toString(
    'base64url',
  );

export const conToken = (token: string, hotel: Hotel, extra: Record<string, string> = {}) => {
  const cabeceras = {
    Authorization: `Bearer ${token}`,
    'X-Gesthor-Sede': inject('entorno')[hotel].sedeId,
    ...extra,
  };
  return (metodo: string, ruta: string, cuerpo?: unknown) =>
    pedir(metodo, ruta, { cuerpo, cabeceras, desde: ipNueva() });
};

export async function cuentaDe(miembroId: string): Promise<string> {
  const filas = await consultar<{ cuenta_id: string }>(
    'SELECT cuenta_id FROM miembros WHERE id = $1',
    [miembroId],
  );
  return filas[0]!.cuenta_id;
}

/** Los hechos de una empresa sin pasar por la API ni por RLS. */
export const registroEnBase = (empresaId: string, tipo = '%') =>
  consultar<{ id: string; tipo: string; dispositivo: string | null; todo: string }>(
    `SELECT id, tipo, dispositivo, to_jsonb(a)::text AS todo FROM auditoria a
      WHERE empresa_id = $1 AND tipo LIKE $2 ORDER BY ocurrido_en, id`,
    [empresaId, tipo],
  );

/** Una consulta con el rol de la API y el contexto que un atacante con SQL podría ponerse. */
export async function comoRolApp(consulta: string, contexto: Record<string, string> = {}) {
  const app = conectarComoApp();
  try {
    return await app.db.transaction(async (tx) => {
      for (const [llave, valor] of Object.entries(contexto))
        await tx.execute(sql`SELECT set_config(${llave}, ${valor}, true)`);
      return (await tx.execute(sql.raw(consulta))).rows;
    });
  } finally {
    await app.pool.end();
  }
}

/** Código de PostgreSQL con que se rechazó, o «pasó». */
export const rechazo = (trabajo: Promise<unknown>): Promise<string> =>
  trabajo.then(
    () => 'pasó',
    (e: { cause?: { code?: string } }) => e.cause?.code ?? 'sin código',
  );

/** Siembra `n` hechos en 2021, a un segundo cada uno, sin pasar por la outbox. */
export const sembrarHechos = (empresaId: string, usuarioId: string, n: number, tipo: string) =>
  consultar(
    `INSERT INTO auditoria (empresa_id, id, usuario_id, tipo, version, carga, ocurrido_en,
                            registrado_en)
       SELECT $1::uuid, gen_random_uuid(), $2::uuid, $4, 1, '{"numero":"101"}',
              timestamptz '2021-03-01T12:00:00Z' + g * interval '1 second', now()
         FROM generate_series(1, $3::int) g`,
    [empresaId, usuarioId, n, tipo],
  );

/** Quita lo sembrado en 2021: hay que ser superusuario y apagar el disparador, que es justo lo que protege. */
export async function quitarSembrados(): Promise<void> {
  const admin = conectarBasePrueba();
  try {
    await admin.db.transaction(async (tx) => {
      await tx.execute(sql`ALTER TABLE auditoria DISABLE TRIGGER auditoria_inmutable`);
      await tx.execute(sql`DELETE FROM auditoria WHERE ocurrido_en < '2022-01-01'`);
      await tx.execute(sql`ALTER TABLE auditoria ENABLE ALWAYS TRIGGER auditoria_inmutable`);
    });
  } finally {
    await admin.pool.end();
  }
}
