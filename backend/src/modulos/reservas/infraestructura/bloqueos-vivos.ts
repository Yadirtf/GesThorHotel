import type { BloqueoConHabitaciones } from '../dominio/bloqueo';
import type { Fecha } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Noches } from '../dominio/noches';

/** De la sede activa, sin soltar y sin vencer ese día (#93). `b` es `bloqueos`. */
export const bloqueosVivos = (hoy: Fecha): SQL => sql`
  b.empresa_id = public.app_empresa_id() AND b.sede_id = public.app_sede_id()
  AND NOT b.soltado AND b.hasta >= ${hoy}`;

/** `FROM … WHERE` de las habitaciones (`a`) que alguien tiene apartadas en alguna de esas noches. */
export const apartadasEn = ({ entrada, salida }: Noches, hoy: Fecha): SQL => sql`
  FROM bloqueos b
  JOIN habitaciones_apartadas a
    ON a.empresa_id = b.empresa_id AND a.sede_id = b.sede_id AND a.bloqueo_id = b.id
 WHERE ${bloqueosVivos(hoy)} AND NOT a.confirmada AND b.salida > ${entrada} AND b.entrada < ${salida}`;

export async function leerBloqueos(
  tx: Transaccion,
  donde: SQL,
): Promise<readonly BloqueoConHabitaciones[]> {
  const { rows } = await tx.execute<BloqueoConHabitaciones & Record<string, unknown>>(sql`
    SELECT b.id AS "bloqueoId", b.grupo_id AS "grupoId", b.entrada::text, b.salida::text,
           b.hasta::text, b.soltado,
           (SELECT json_agg(json_build_object('habitacionId', a.habitacion_id, 'tipoId', a.tipo_id,
                                             'confirmada', a.confirmada))
              FROM habitaciones_apartadas a
             WHERE a.empresa_id = b.empresa_id AND a.sede_id = b.sede_id
               AND a.bloqueo_id = b.id) AS habitaciones
      FROM bloqueos b WHERE ${donde}
     ORDER BY b.entrada, b.salida, b.id`);
  return rows;
}

export async function leerBloqueo(
  tx: Transaccion,
  bloqueoId: string,
): Promise<BloqueoConHabitaciones | null> {
  const [bloqueo] = await leerBloqueos(
    tx,
    sql`b.empresa_id = public.app_empresa_id() AND b.sede_id = public.app_sede_id() AND b.id = ${bloqueoId}`,
  );
  return bloqueo ?? null;
}

/** Con el turno de reservas tomado y después de leerlas: si no cambia exactamente esas, algo va mal. */
export async function confirmarApartadas(
  tx: Transaccion,
  bloqueoId: string,
  habitacionIds: readonly string[],
  todas: boolean,
): Promise<void> {
  const { rowCount } = await tx.execute(sql`
    UPDATE habitaciones_apartadas SET confirmada = true
     WHERE ${EN_SEDE} AND bloqueo_id = ${bloqueoId}
       AND habitacion_id = ANY (${sql.param([...habitacionIds])}::uuid[])`);
  if (rowCount !== habitacionIds.length) throw new Error('No se confirmaron las que se pidieron');
  // Si justo ahora venció, la base no lo toca: vencido ya no cuenta, con o sin cerrar.
  if (todas) {
    await tx.execute(
      sql`UPDATE bloqueos SET soltado = true WHERE ${EN_SEDE} AND id = ${bloqueoId}`,
    );
  }
}
