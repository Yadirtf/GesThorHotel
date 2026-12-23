import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { HabitacionesVendibles } from '../aplicacion/puertos/habitaciones-vendibles';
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

  async retenerActivas(tx, tipoId) {
    const { rows } = await recibir(tx).execute<{ id: string; numero: string }>(sql`
      SELECT id, numero FROM habitaciones
       WHERE ${EN_SEDE} AND tipo_id = ${tipoId} AND estado = 'activa'
       ORDER BY id FOR SHARE`);
    return rows.sort((a, b) => ordenNatural(a.numero, b.numero)).map((h) => h.id);
  },

  async fueraDeServicio(tx) {
    const { rows } = await recibir(tx).execute<{ id: string }>(sql`
      SELECT habitacion_id AS id FROM estados_habitacion
       WHERE ${EN_SEDE} AND estado = 'fuera-de-servicio'`);
    return rows.map((h) => h.id);
  },

  plano: (tx) => leerPlano(recibir(tx)),
};
