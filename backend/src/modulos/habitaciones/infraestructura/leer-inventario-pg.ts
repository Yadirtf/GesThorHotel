import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Inventario } from '../dominio/inventario';

/**
 * Las tres listas en una sola sentencia: así una habitación nunca cita un tipo o un piso que no llegó. Filtra por
 * la sede activa porque RLS deja leer todas las sedes de la persona (ADR-0005 §4). Los topes acotan el tamaño.
 */
const INVENTARIO = sql`
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object('pisoId', id, 'nombre', nombre)), '[]')
       FROM pisos WHERE empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()) AS pisos,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('tipoId', id, 'nombre', nombre, 'capacidad', capacidad,
              'camas', camas, 'amenidades', to_jsonb(amenidades))), '[]')
       FROM tipos_habitacion
      WHERE empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()) AS tipos,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('habitacionId', id, 'numero', numero, 'tipoId', tipo_id,
              'pisoId', piso_id, 'estado', estado)), '[]')
       FROM habitaciones
      WHERE empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()) AS habitaciones`;

export async function leerInventario(tx: Transaccion): Promise<Inventario> {
  const { rows } = await tx.execute<{ [K in keyof Inventario]: Inventario[K] }>(INVENTARIO);
  const [inventario] = rows;
  if (!inventario) throw new Error('El inventario no devolvió su fila');
  return inventario;
}
