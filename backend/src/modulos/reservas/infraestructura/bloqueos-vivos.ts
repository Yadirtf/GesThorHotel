import type { Fecha } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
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
 WHERE ${bloqueosVivos(hoy)} AND b.salida > ${entrada} AND b.entrada < ${salida}`;
