import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import {
  apartadasEn,
  apartado,
  integros as bloqueosIntegros,
  sinFuga as sinFugaBloqueos,
} from './apoyo-bloqueos';
import { atacadas } from './apoyo-cambios';
import { agregar, habitaciones, venta } from './apoyo-grupos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a confirmar lo apartado (#93, ADR-0027 puntos 17 a 23): pedidos legítimos y lo guardado. */
/** Lo de 0045: ni en una respuesta ni en el registro. */
export const FUGA_CONFIRMAR =
  /confirmar_una_vez|cambiar_en_sede_activa|No se confirmaron|"confirmada"/;
export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaBloqueos(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CONFIRMAR);
}
/** Solo el código y el mensaje: ni de quién es ni qué hay guardado. */
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(Object.keys(r.json ?? {}).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
}

/** Uno que nadie tiene. */
export const otroId = (): string => randomUUID();

export interface Lote {
  readonly bloqueoId: string;
  readonly grupoId: string;
  readonly tipoId: string;
}
/** Aparta `cuantas` para un grupo nuevo y devuelve lo que hace falta para confirmarlas. */
export async function lote(
  llamar: Llamar,
  tipoId: string,
  cuantas = 1,
  cambios = {},
): Promise<Lote> {
  const { p } = await apartado(llamar, tipoId, cuantas, cambios);
  return { bloqueoId: p.bloqueoId, grupoId: p.grupoId, tipoId };
}

/** `n` habitaciones de ese lote, con sus noches y su precio. */
export const pedidoDe = ({ bloqueoId, tipoId }: Lote, n = 1, cambios = {}) => ({
  ...venta(habitaciones(tipoId, n)),
  bloqueoId: bloqueoId as unknown,
  ...cambios,
});
export const confirmar = (
  llamar: Llamar,
  l: Lote,
  n = 1,
  cambios: Record<string, unknown> = {},
): Promise<Respuesta> => agregar(llamar, l.grupoId, pedidoDe(l, n, cambios));

/** Confirma (falla la prueba si no da 201) y devuelve lo pedido, lo respondido y las reservas nuevas. */
export async function confirmado(llamar: Llamar, l: Lote, n = 1, cambios = {}) {
  const p = pedidoDe(l, n, cambios);
  const r = await agregar(llamar, l.grupoId, p);
  sinFuga(r, 201, 'confirmar');
  return { p, r, ids: p.habitaciones.map((h) => (h as { reservaId: string }).reservaId) };
}

/** Cuántas siguen apartadas según la respuesta. */
export const pendientes = (r: Respuesta): number =>
  apartadasEn(r).reduce((t, b) => t + b.habitaciones.reduce((n, h) => n + h.cuantas, 0), 0);

interface EnBase {
  readonly soltado: boolean;
  readonly apartadas: string[];
  readonly confirmadas: string[];
}
/** Cómo quedó el lote, como superusuario. */
export async function enBase(bloqueoId: string): Promise<EnBase> {
  const [fila] = await consultar<EnBase>(
    `SELECT b.soltado,
            coalesce(array_agg(a.habitacion_id::text) FILTER (WHERE NOT a.confirmada), '{}') AS apartadas,
            coalesce(array_agg(a.habitacion_id::text) FILTER (WHERE a.confirmada), '{}') AS confirmadas
       FROM bloqueos b JOIN habitaciones_apartadas a
         ON (a.empresa_id, a.sede_id, a.bloqueo_id) = (b.empresa_id, b.sede_id, b.id)
      WHERE b.id = $1 GROUP BY b.empresa_id, b.sede_id, b.id, b.soltado`,
    [bloqueoId],
  );
  if (!fila) throw new Error('No está ese lote');
  return fila;
}
/** La habitación que le tocó a una reserva. */
export async function habitacionDe(reservaId: string): Promise<string> {
  const [fila] = await consultar<{ id: string }>(
    'SELECT habitacion_id AS id FROM estadias WHERE reserva_id = $1',
    [reservaId],
  );
  return fila?.id ?? '';
}

/** Lo de los bloqueos, y además: cada confirmada es una reserva de su grupo, y sin pendientes el lote está cerrado. */
export async function integros(): Promise<void> {
  await bloqueosIntegros();
  const mal = await consultar(
    `WITH l AS (
       SELECT b.empresa_id, b.sede_id, b.id, b.grupo_id, b.entrada, b.salida, b.soltado,
              array_agg(a.habitacion_id::text ORDER BY a.habitacion_id::text) FILTER (WHERE a.confirmada) AS hechas,
              bool_and(a.confirmada) AS todas
         FROM bloqueos b JOIN habitaciones_apartadas a
           ON (a.empresa_id, a.sede_id, a.bloqueo_id) = (b.empresa_id, b.sede_id, b.id)
        WHERE b.empresa_id = ANY($1)
        GROUP BY b.empresa_id, b.sede_id, b.id)
     SELECT 'sin cerrar' AS mal, id FROM l WHERE todas AND NOT soltado
      UNION ALL
     SELECT 'descuadrado', id FROM l WHERE hechas IS DISTINCT FROM (
       SELECT array_agg(o.carga->>'habitacionId' ORDER BY o.carga->>'habitacionId')
         FROM plataforma.outbox o
         JOIN reservas r ON (r.empresa_id, r.sede_id) = (o.empresa_id, o.sede_id)
              AND r.id::text = o.carga->>'reservaId' AND r.grupo_id = l.grupo_id
        WHERE (o.empresa_id, o.sede_id) = (l.empresa_id, l.sede_id)
          AND o.tipo = 'reservas.reserva-creada' AND o.carga->>'bloqueoId' = l.id::text
          AND (o.carga->>'entrada', o.carga->>'salida') = (l.entrada::text, l.salida::text))`,
    [atacadas()],
  );
  expect(mal).toEqual([]);
}

/** `n` reservas en pie para ese grupo, en noches lejanas y sin gastar el cupo de nadie. */
export const llenarGrupo = (grupoId: string, tipoId: string, habitacionId: string, n: number) =>
  consultar(
    `WITH g AS (SELECT empresa_id, sede_id FROM grupos WHERE id = $1),
     r AS (INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica, grupo_id)
           SELECT g.empresa_id, g.sede_id, gen_random_uuid(), $5::int + i, $2, 2, 1, $1
             FROM g, generate_series(1, $4::int) i RETURNING empresa_id, sede_id, id, numero - $5::int AS i),
     n AS (INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
           SELECT empresa_id, sede_id, id, current_date + 400 + i, 120000 FROM r)
     INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
     SELECT empresa_id, sede_id, gen_random_uuid(), $3, current_date + 400 + i, current_date + 401 + i, id FROM r`,
    [grupoId, tipoId, habitacionId, n, 50_000],
  );
