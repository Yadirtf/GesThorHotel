import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { sinRastro } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { type Empleado, recepcionistas } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al reparto de la limpieza (#89): personal, pedidos legítimos y foto de lo guardado. */
export const REPARTO = '/api/v1/limpieza/reparto';
export const MIAS = '/api/v1/limpieza/mis-tareas';
export const rutaTarea = (id: string): string => `${MIAS}/${id}/estado`;
export const HOY = dia(0);
export const AYER = dia(-1);

/** La tabla nueva, su disparador y lo del huésped: ni en una respuesta ni en el registro. */
export const FUGA_REPARTO =
  /asignaciones_limpieza|anotar_cuando|marcada|limpieza:|unnest|\b22P02\b|cuentaId|empresaId|huesped|documento|correo|precio/i;

/** Un rechazo o un éxito limpio, con el código esperado si lo hay. */
export function espera(
  r: Respuesta,
  estado: number,
  codigo?: string,
  muestra = codigo ?? '',
): void {
  sinRastro(r, estado, muestra);
  sinFuga(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_REPARTO);
  if (codigo) {
    expect(r.json?.codigo, muestra).toBe(codigo);
    expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
  }
}

/** Una cuenta nueva con ese rol en la sede. Se quita con `despedir`. */
export async function persona(
  rol: RolSede,
  hotel: 'hotelA' | 'hotelB' = 'hotelA',
  sede?: string,
): Promise<Empleado> {
  const [e] = await recepcionistas(1, hotel, sede);
  await darRol(e!.miembroId, rol);
  return e!;
}
export const darRol = (miembroId: string, rol: RolSede) =>
  consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol]);

export const cambio = (
  habitacionId: unknown,
  miembroId: unknown,
  visto: unknown = null,
): Record<string, unknown> => ({ habitacionId, miembroId, visto });

export const repartir = (llamar: Llamar, cambios: unknown, fecha: unknown = HOY) =>
  llamar('PUT', REPARTO, { fecha, cambios });

/** Reparte y falla la prueba si no da 204. */
export async function dar(llamar: Llamar, id: string, a: string | null, visto?: string | null) {
  espera(await repartir(llamar, [cambio(id, a, visto ?? null)]), 204, undefined, 'repartir');
}

export const marcarTarea = (llamar: Llamar, id: string, estado = 'limpia', estadoVisto = 'sucia') =>
  llamar('PUT', rutaTarea(id), { estado, estadoVisto });

export async function misTareas(llamar: Llamar): Promise<string[]> {
  const r = await llamar('GET', MIAS);
  espera(r, 200, undefined, 'mis tareas');
  return (r.json?.tareas as { habitacionId: string }[]).map((t) => t.habitacionId);
}

interface Fila {
  readonly habitacionId: string;
  readonly estado: string;
  readonly situacion: string | null;
  readonly asignadaA: string | null;
}
/** Lo que ve quien reparte: id → fila. */
export async function reparto(llamar: Llamar): Promise<Record<string, Fila>> {
  const r = await llamar('GET', REPARTO);
  espera(r, 200, undefined, 'reparto');
  return Object.fromEntries((r.json?.habitaciones as Fila[]).map((h) => [h.habitacionId, h]));
}

/** Escribe una asignación como superusuario: la de ayer o una que la API no dejaría. */
export const asignarEnBase = (habitacionId: string, miembroId: string | null, fecha = HOY) =>
  consultar(
    `INSERT INTO asignaciones_limpieza (empresa_id, sede_id, fecha, habitacion_id, miembro_id)
     SELECT empresa_id, sede_id, $3::date, id, $2 FROM habitaciones WHERE id = $1`,
    [habitacionId, miembroId, fecha],
  );

/** Repartos, estados y sus hechos en los dos hoteles, como superusuario, para comparar antes y después. */
export const fotoReparto = (): Promise<object[]> => {
  const { hotelA, hotelB } = inject('entorno');
  return consultar(
    `SELECT to_jsonb(a)::text AS fila FROM asignaciones_limpieza a WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(e)::text FROM estados_habitacion e WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox WHERE empresa_id = ANY($1)
        AND tipo IN ('habitaciones.estado-cambiado', 'limpieza.habitaciones-asignadas') ORDER BY 1`,
    [[hotelA.empresaId, hotelB.empresaId]],
  );
};
export async function sinRepartir(trabajo: () => Promise<void>): Promise<void> {
  const antes = await fotoReparto();
  await trabajo();
  expect(await fotoReparto()).toEqual(antes);
}

/** Los hechos de reparto que nombran esa habitación, del más viejo al más nuevo. */
export const hechosDe = async (numero: string) =>
  (
    await consultar<{ carga: Record<string, unknown> }>(
      `SELECT carga FROM plataforma.outbox WHERE tipo = 'limpieza.habitaciones-asignadas'
          AND carga->'numeros' ? $1 ORDER BY ocurrido_en, registrado_en`,
      [numero],
    )
  ).map((f) => f.carga);
export const numeroDe = async (id: string): Promise<string> =>
  (await consultar<{ numero: string }>('SELECT numero FROM habitaciones WHERE id = $1', [id]))[0]!
    .numero;
export const inventado = (): string => randomUUID();
