import { expect } from 'vitest';
import { atacadas, descuadradas } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, limpiasEnVenta } from './apoyo-llegadas';
import { RESERVAS, vendida } from './apoyo-reservas';
import { niega as niegaSalida, sinFuga as sinFugaSalidas } from './apoyo-salidas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a cambiar de habitación con el huésped adentro (#103, ADR-0037). */
export const rutaHabitacion = (id: string) => `${RESERVAS}/${id}/habitacion`;
/** Lo de 0059: ni en una respuesta ni en el registro. */
export const FUGA_CAMBIO =
  /habitacion_desde|habitaciones_dejadas|estadia_pasada|dejada_solo|recordar_desde|anotar_habitacion|ya durmió ahí|se anota sola|desde hoy y sin mover/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaSalidas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CAMBIO);
}
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  niegaSalida(r, estado, codigo, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CAMBIO);
}

export const pedido = (habitacionId: unknown, cambios: Record<string, unknown> = {}) => ({
  ...{ habitacionId, versionVista: 2 as unknown, motivo: 'dano' as unknown },
  ...cambios,
});
export const pasar = (llamar: Llamar, id: string, habitacionId: unknown, cambios = {}) =>
  llamar('PUT', rutaHabitacion(id), pedido(habitacionId, cambios));
export const ver = (llamar: Llamar, id: string) => llamar('GET', rutaHabitacion(id));
/** Pasa (falla la prueba si no da 200). */
export async function paso(llamar: Llamar, id: string, habitacionId: string, cambios = {}) {
  const r = await pasar(llamar, id, habitacionId, cambios);
  sinFuga(r, 200, 'cambiar de habitación');
  return r;
}

export const primero = <T>(lista: readonly T[]): T => {
  const [x] = lista;
  if (x === undefined) throw new Error('No hay ninguno');
  return x;
};

/** Habitaciones limpias, para dos y a $ 120.000 la noche, que se van usando de a una. De a 50 por tipo. */
export async function limpiasDe(dueno: Llamar, n: number) {
  const tipoDe = new Map<string, string>();
  for (let faltan = n; faltan > 0; faltan -= 50) {
    const t = await limpiasEnVenta(dueno, Math.min(faltan, 50));
    for (const id of t.ids) tipoDe.set(id, t.tipoId);
  }
  const ids = [...tipoDe.keys()];
  const tipoId = primero([...tipoDe.values()]);
  let usadas = 0;
  const libre = () => primero(ids.slice((usadas += 1) - 1));
  const reservada = async (llamar: Llamar, desde = -1, hasta = 2, cambios = {}) => {
    const a = libre();
    const fechas = { habitacionId: a, entrada: dia(desde), salida: dia(hasta) };
    const totalVisto = `${120_000 * (hasta - desde)}.00`;
    const { p } = await vendida(llamar, tipoDe.get(a) ?? tipoId, {
      ...fechas,
      totalVisto,
      ...cambios,
    });
    return { id: p.reservaId, a };
  };
  /** Con el check-in hecho, en `a`. */
  const adentro = async (llamar: Llamar, desde = -1, hasta = 2, cambios = {}) => {
    const r = await reservada(llamar, desde, hasta, cambios);
    return { ...r, llegadaId: await alojada(llamar, r.id, { yaEstaba: desde < 0 }) };
  };
  return { tipoId, ids, libre, reservada, adentro };
}
export type Limpias = Awaited<ReturnType<typeof limpiasDe>>;

interface Estancia {
  readonly habitacion: string;
  readonly desde: string | null;
  readonly dejadas: string[];
  readonly version: number;
  readonly avisos: number;
}
/** Dónde está, desde cuándo, dónde durmió antes y cuántas veces se avisó, como superusuario. */
export const estancia = async (id: string): Promise<Estancia> =>
  primero(
    await consultar<Estancia>(
      `SELECT habitacion_id AS habitacion, habitacion_desde::text AS desde, version,
              ARRAY(SELECT d.habitacion_id || ' ' || d.desde || ' ' || d.hasta
                      FROM habitaciones_dejadas d WHERE d.reserva_id = $1::uuid ORDER BY d.desde) AS dejadas,
              (SELECT count(*)::int FROM plataforma.outbox WHERE tipo = 'reservas.habitacion-cambiada'
                  AND carga->>'reservaId' = $1::text) AS avisos
         FROM estadias WHERE reserva_id = $1::uuid`,
      [id],
    ),
  );
export const tramo = (habitacionId: string, desde: number, hasta: number) =>
  `${habitacionId} ${dia(desde)} ${dia(hasta)}`;
export const estadoDe = async (habitacionId: string) =>
  primero(
    await consultar<{ estado: string }>(
      'SELECT estado FROM estados_habitacion WHERE habitacion_id = $1',
      [habitacionId],
    ),
  ).estado;

const foto = () =>
  consultar(
    `${['estadias', 'habitaciones_dejadas', 'estados_habitacion', 'noches_reserva', 'habitaciones']
      .map((t) => `SELECT to_jsonb(x)::text AS fila FROM ${t} x WHERE empresa_id = ANY($1)`)
      .join(' UNION ALL ')}
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo ~ '^(folios|reservas|habitaciones)[.]' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` mueve a nadie, ensucia ni avisa. */
export async function intacto(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Nadie comparte una noche, tampoco una ya dormida; lo dejado empieza al entrar y no tiene huecos. */
export async function enOrden(): Promise<void> {
  const mal = await consultar(
    `WITH t AS (
       SELECT empresa_id, reserva_id, habitacion_id, coalesce(habitacion_desde, entrada) AS desde, salida AS hasta
         FROM estadias WHERE empresa_id = ANY($1) AND liberada_por IS NULL
       UNION ALL
       SELECT d.empresa_id, d.reserva_id, d.habitacion_id, d.desde, d.hasta FROM habitaciones_dejadas d
         JOIN estadias e USING (empresa_id, sede_id, reserva_id)
        WHERE d.empresa_id = ANY($1) AND e.liberada_por IS NULL)
     SELECT 'dos a la vez' AS mal, t.reserva_id FROM t JOIN t o USING (empresa_id, habitacion_id)
      WHERE t.reserva_id < o.reserva_id AND t.desde < o.hasta AND o.desde < t.hasta
     UNION ALL
     SELECT 'huecos', e.reserva_id FROM estadias e JOIN t USING (empresa_id, reserva_id)
      GROUP BY e.reserva_id, e.entrada, e.salida
     HAVING min(t.desde) <> e.entrada OR sum(t.hasta - t.desde) <> e.salida - e.entrada`,
    [atacadas()],
  );
  expect(mal).toEqual([]);
  expect(await descuadradas()).toBe(0);
}
