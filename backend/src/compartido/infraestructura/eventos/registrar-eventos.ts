import { sql } from 'drizzle-orm';
import type { EventoDominio } from '../../dominio/evento-dominio';
import { anotarTemas } from '../avisos/temas-anotados';
import type { Transaccion } from '../base-datos/transaccion';

/** bigint no tiene JSON: viaja como texto exacto, igual que `Dinero` (que ya trae su toJSON). */
const sinBigint = (_clave: string, valor: unknown): unknown =>
  typeof valor === 'bigint' ? valor.toString() : valor;

/**
 * Escribe los eventos en la outbox dentro de la transacción del cambio que los produjo: o se guardan
 * los dos o ninguno. La base toma empresa, sede y usuario del contexto de la transacción (disparador).
 * Deja anotado qué pantallas en vivo cambian: se avisa al confirmar (ADR-0023).
 * La usan los repositorios al guardar un agregado, con la `tx` que reciben de ejecutarEnEmpresa.
 */
export async function registrarEventos(
  tx: Transaccion,
  eventos: readonly EventoDominio[],
): Promise<void> {
  if (eventos.length === 0) return;
  const filas = eventos.map(
    (evento) =>
      sql`(${evento.tipo}, ${evento.version ?? 1}, ${JSON.stringify(evento.carga, sinBigint)}::jsonb, ${evento.ocurridoEn})`,
  );
  await tx.execute(
    sql`INSERT INTO plataforma.outbox (tipo, version, carga, ocurrido_en) VALUES ${sql.join(filas, sql`, `)}`,
  );
  anotarTemas(tx, eventos);
}
