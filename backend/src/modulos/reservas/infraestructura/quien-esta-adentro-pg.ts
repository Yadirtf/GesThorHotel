import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { PorComprobar } from '../aplicacion/puertos/llegadas';

const PRIMER_DIA = '2020-01-01';

/**
 * Con el check-out hecho ya quedó sucia en ese momento: lo que se marque después vale. Y donde alguien ya
 * entró no se recibe a otro: de madrugada, la noche de ayer y la de hoy no se cruzan pero están abiertas a la vez.
 */
export async function leerUsadas(
  tx: Transaccion,
  habitaciones: readonly PorComprobar[],
  reservaId: string | null,
  hoy: Fecha,
): Promise<ReadonlySet<string>> {
  // La más antigua que importa: sin ella se recorrerían todas las estadías de la sede.
  const minima = habitaciones
    .map((h) => h.desde ?? PRIMER_DIA)
    .reduce<string>((menor, desde) => (desde < menor ? desde : menor), hoy);
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT h.id FROM unnest(${sql.param(habitaciones.map((h) => h.habitacionId))}::uuid[],
                            ${sql.param(habitaciones.map((h) => h.desde))}::date[]) AS h (id, desde)
     WHERE EXISTS (SELECT 1 FROM estadias e
                    WHERE e.empresa_id = public.app_empresa_id() AND e.sede_id = public.app_sede_id()
                      AND e.habitacion_id = h.id AND e.salida >= ${minima}
                      AND (e.salida <= ${hoy} AND e.salida >= coalesce(h.desde, ${PRIMER_DIA}::date)
                           OR e.salida > ${hoy} AND e.entrada <= ${hoy} AND e.llegada_id IS NOT NULL)
                      AND e.liberada_por IS NULL AND e.salida_id IS NULL AND e.reserva_id IS DISTINCT FROM ${reservaId}::uuid)`);
  return new Set(rows.map((h) => h.id));
}

/** Si después llegó otro a la misma habitación, el anterior ya no está: solo faltó anotarlo. */
export async function leerAdentro(
  tx: Transaccion,
  desde: Fecha,
  hoy: Fecha,
): Promise<ReadonlyMap<string, Fecha>> {
  const { rows } = await tx.execute<{ id: string; salida: Fecha }>(sql`
    SELECT e.habitacion_id AS id, max(e.salida)::text AS salida FROM estadias e
     WHERE e.empresa_id = public.app_empresa_id() AND e.sede_id = public.app_sede_id()
       AND e.salida >= ${desde} AND e.entrada <= ${hoy}
       AND e.liberada_por IS NULL AND e.llegada_id IS NOT NULL AND e.salida_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM estadias n
                        WHERE n.empresa_id = e.empresa_id AND n.sede_id = e.sede_id
                          AND n.habitacion_id = e.habitacion_id AND n.salida > e.salida
                          AND coalesce(n.habitacion_desde, n.entrada) BETWEEN e.salida AND ${hoy} AND n.llegada_id IS NOT NULL)
     GROUP BY e.habitacion_id`);
  return new Map(rows.map((h) => [h.id, h.salida]));
}
