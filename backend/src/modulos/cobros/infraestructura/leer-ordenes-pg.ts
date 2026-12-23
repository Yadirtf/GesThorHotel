import { Dinero } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Orden, Pago, SedeDeOrden } from '../dominio/orden';

/** La empresa sale siempre del contexto de la transacción, nunca de lo que llega. */
export const EN_EMPRESA = sql`empresa_id = public.app_empresa_id()`;

interface Fila extends Record<string, unknown> {
  readonly ordenId: string;
  readonly ofertaNumero: number;
  readonly planId: string;
  readonly planNombre: string;
  readonly catalogoVersion: string;
  readonly subtotal: string;
  readonly iva: string;
  readonly total: string;
  readonly estado: Orden['estado'];
  readonly sedes: readonly SedeDeOrden[];
  readonly pagos: readonly (Omit<Pago, 'venceEn'> & { readonly venceEn: string })[];
}

export async function leerOrden(tx: Transaccion, ordenId: string): Promise<Orden | null> {
  const { rows } = await tx.execute<Fila>(sql`
    SELECT o.id AS "ordenId", o.oferta_numero AS "ofertaNumero", o.plan_id AS "planId", n.nombre AS "planNombre",
           o.catalogo_version AS "catalogoVersion", o.subtotal, o.iva, o.total, o.estado,
           (SELECT jsonb_agg(jsonb_build_object('habitaciones', s.habitaciones, 'modulos', s.modulos) ORDER BY s.numero)
              FROM orden_plan_sedes s WHERE s.empresa_id = o.empresa_id AND s.orden_id = o.id) AS sedes,
           (SELECT coalesce(jsonb_agg(jsonb_build_object('referencia', p.referencia, 'modo', p.modo, 'estado', p.estado,
                     'transaccionId', p.transaccion_id, 'venceEn', p.vence_en) ORDER BY p.creado_en DESC, p.referencia), '[]')
              FROM pagos_plan p WHERE p.empresa_id = o.empresa_id AND p.orden_id = o.id) AS pagos
      FROM ordenes_plan o
      JOIN plataforma.oferta_planes n ON n.numero = o.oferta_numero AND n.plan_id = o.plan_id
     WHERE o.empresa_id = public.app_empresa_id() AND o.id = ${ordenId}`);
  const fila = rows[0];
  if (!fila) return null;
  return {
    ...fila,
    subtotal: dinero(fila.subtotal),
    iva: dinero(fila.iva),
    total: dinero(fila.total),
    pagos: fila.pagos.map((p) => ({ ...p, venceEn: new Date(p.venceEn) })),
  };
}

function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error('La base devolvió un monto que no se entiende');
  return leido.valor;
}
