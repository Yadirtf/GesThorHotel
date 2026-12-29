import { type SQL, sql } from 'drizzle-orm';
import type { Noches } from '../dominio/noches';

/** El primer día en la habitación donde está: si cambió con el check-in hecho (#103), no es el de la entrada. */
export const EN_SU_HABITACION = sql`coalesce(habitacion_desde, entrada)`;

/**
 * `FROM … WHERE` de las habitaciones (`d`) que alguien dejó y en las que durmió alguna de esas noches. Solo importan de
 * madrugada, cuando la noche de ayer todavía se vende.
 */
export const dejadasEn = ({ entrada, salida }: Noches): SQL => sql`
  FROM habitaciones_dejadas d
  JOIN estadias s ON s.empresa_id = d.empresa_id AND s.sede_id = d.sede_id AND s.reserva_id = d.reserva_id
 WHERE d.empresa_id = public.app_empresa_id() AND d.sede_id = public.app_sede_id()
   AND d.hasta > ${entrada} AND d.desde < ${salida} AND s.liberada_por IS NULL`;
