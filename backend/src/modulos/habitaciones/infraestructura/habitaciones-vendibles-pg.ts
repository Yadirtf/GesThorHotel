import { type SQL, sql } from 'drizzle-orm';
import type { TransaccionAbierta } from '../../../compartido/aplicacion/puertos/transaccion-abierta';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type {
  HabitacionActiva,
  HabitacionesVendibles,
} from '../aplicacion/puertos/habitaciones-vendibles';
import { ESTA_LIMPIA, type EstadoDelDia } from '../dominio/estado-del-dia';
import { estadosParaLimpiezaPg } from './estados-para-limpieza-pg';
import { leerPlano } from './plano-sede-pg';
import { ordenNatural } from '../dominio/numero-habitacion';

/** Habitaciones activas para el módulo de reservas (#73), dentro de su transacción. */
export const habitacionesVendiblesPg: HabitacionesVendibles = {
  async activas(tx) {
    const { rows } = await recibir(tx).execute<{
      tipoId: string;
      nombre: string;
      capacidad: number;
      habitaciones: string[];
    }>(sql`
      SELECT t.id AS "tipoId", t.nombre, t.capacidad, h.habitaciones
        FROM (SELECT tipo_id, array_agg(id::text) AS habitaciones
                FROM habitaciones WHERE ${EN_SEDE} AND estado = 'activa' GROUP BY tipo_id) h
        JOIN (SELECT id, nombre, capacidad FROM tipos_habitacion WHERE ${EN_SEDE}) t ON t.id = h.tipo_id
       ORDER BY lower(t.nombre), t.id`);
    return rows;
  },

  async retenerActivas(tx, tipoIds) {
    // En una sola sentencia y por id, también con varios tipos: dos ventas nunca las toman en orden contrario.
    const { rows } = await recibir(tx).execute<{ id: string; numero: string; tipoId: string }>(sql`
      SELECT id, numero, tipo_id AS "tipoId" FROM habitaciones
       WHERE ${EN_SEDE} AND tipo_id = ANY(${sql.param(tipoIds)}::uuid[]) AND estado = 'activa'
       ORDER BY id FOR SHARE`);
    const porTipo = new Map<string, string[]>();
    for (const { id, tipoId } of rows.sort((a, b) => ordenNatural(a.numero, b.numero))) {
      porTipo.set(tipoId, [...(porTipo.get(tipoId) ?? []), id]);
    }
    return porTipo;
  },

  activa: (tx, id) => leerActiva(tx, id, sql``),
  retenerActiva: (tx, id) => leerActiva(tx, id, sql`FOR SHARE`),

  async retener(tx, habitacionIds) {
    // El mismo candado y orden que la limpieza: dos que toman varias no se esperan una a la otra.
    await recibir(tx).execute(sql`
      SELECT 1 FROM habitaciones
       WHERE ${EN_SEDE} AND id = ANY(${sql.param(habitacionIds)}::uuid[])
       ORDER BY id FOR NO KEY UPDATE`);
  },

  async numero(tx, habitacionId) {
    const { rows } = await recibir(tx).execute<{ numero: string }>(
      sql`SELECT numero FROM habitaciones WHERE ${EN_SEDE} AND id = ${habitacionId}`,
    );
    if (!rows[0]) throw new Error('Esa habitación no es de la sede');
    return rows[0].numero;
  },

  async fueraDeServicio(tx) {
    const { rows } = await recibir(tx).execute<{ id: string }>(sql`
      SELECT habitacion_id AS id FROM estados_habitacion
       WHERE ${EN_SEDE} AND estado = 'fuera-de-servicio'`);
    return rows.map((h) => h.id);
  },

  async marcas(tx, habitacionIds) {
    const { rows } = await recibir(tx).execute<{
      id: string;
      estado: EstadoDelDia;
      marcadaEn: string | null;
    }>(sql`
      SELECT habitacion_id AS id, estado,
             to_char(marcada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "marcadaEn"
        FROM estados_habitacion
       WHERE ${EN_SEDE} AND habitacion_id = ANY(${sql.param(habitacionIds)}::uuid[])`);
    return new Map(
      rows.map(({ id, estado, marcadaEn }) => [
        id,
        { estado, marcadaEn: marcadaEn === null ? null : new Date(marcadaEn) },
      ]),
    );
  },

  async ensuciar(tx, habitacionId) {
    const [habitacion] = await estadosParaLimpiezaPg.retener(tx, [habitacionId]);
    if (!habitacion || habitacion.estado === 'fuera-de-servicio') return null;
    // También si ya estaba sucia: se usó otra vez, y una marca hecha sin señal antes de eso ya no vale (ADR-0038).
    await estadosParaLimpiezaPg.guardar(tx, [habitacionId], 'sucia');
    return ESTA_LIMPIA.includes(habitacion.estado)
      ? { numero: habitacion.numero, anterior: habitacion.estado }
      : null;
  },

  plano: (tx) => leerPlano(recibir(tx)),
};

/**
 * En dos pasos: si al retenerla se espera a quien le cambia el tipo, un JOIN se quedaría con el tipo de antes y diría
 * que la habitación no existe.
 */
async function leerActiva(
  tx: TransaccionAbierta,
  habitacionId: string,
  retener: SQL,
): Promise<HabitacionActiva | null> {
  const { rows } = await recibir(tx).execute<{ numero: string; tipoId: string }>(sql`
    SELECT numero, tipo_id AS "tipoId" FROM habitaciones
     WHERE ${EN_SEDE} AND id = ${habitacionId} AND estado = 'activa' ${retener}`);
  const [habitacion] = rows;
  if (!habitacion) return null;
  const { rows: tipos } = await recibir(tx).execute<{ capacidad: number }>(sql`
    SELECT capacidad FROM tipos_habitacion WHERE ${EN_SEDE} AND id = ${habitacion.tipoId}`);
  const [tipo] = tipos;
  if (!tipo) throw new Error('La habitación no tiene su tipo');
  return { ...habitacion, capacidad: tipo.capacidad };
}
