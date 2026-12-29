import { Dinero } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';

/** En todas las sedes del hotel, también las que esta persona no ve: de ellas solo sale el total. */
export async function deudaDe(tx: Transaccion, companiaId: string): Promise<Dinero> {
  const { rows } = await tx.execute<{ deuda: string }>(
    sql`SELECT public.deuda_de_compania(${companiaId})::text AS deuda`,
  );
  return dinero(rows[0]?.deuda ?? '');
}

/** Lo pasado menos lo pagado, en las sedes del contexto y en la activa. */
export async function deudaVisible(
  tx: Transaccion,
  companiaId: string,
): Promise<{ readonly saldo: Dinero; readonly enSede: Dinero }> {
  const { rows } = await tx.execute<{ saldo: string; enSede: string }>(sql`
    SELECT coalesce(sum(d.valor), 0)::text AS saldo,
           coalesce(sum(d.valor) FILTER (WHERE d.sede_id = public.app_sede_id()), 0)::text AS "enSede"
      FROM deudas_compania d
     WHERE d.empresa_id = public.app_empresa_id() AND d.compania_id = ${companiaId}`);
  return { saldo: dinero(rows[0]?.saldo ?? ''), enSede: dinero(rows[0]?.enSede ?? '') };
}

export function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error('La base devolvió un monto ilegible');
  return leido.valor;
}
