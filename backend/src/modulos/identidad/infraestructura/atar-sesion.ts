import { sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { huella } from './huella';

/**
 * Ata la sesión recién abierta al dispositivo compartido del navegador (#203), en la misma transacción que la abre:
 * nunca queda viva una sin el cierre por falta de uso. Si la cookie ya no sirve, la sesión queda normal.
 */
export async function atarSesion(
  tx: Transaccion,
  sesionId: string | null,
  dispositivo: string | null,
): Promise<void> {
  if (sesionId === null || dispositivo === null) return;
  await tx.execute(sql`SELECT plataforma.atar_sesion(${sesionId}::uuid, ${huella(dispositivo)})`);
}
