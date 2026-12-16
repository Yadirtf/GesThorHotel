import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioPurgaInvitaciones } from '../aplicacion/puertos/purga-invitaciones';

const SIN_CONTEXTO = { cuentaId: null, empresaId: null } as const;

/**
 * Por plataforma.purgar_invitaciones (0011): recorre todas las empresas, así que va sin contexto y la
 * función entra a cada una con el suyo. Toma las invitaciones con SKIP LOCKED en el mismo orden que anular y
 * reenviar: dos instancias purgando, o el dueño gestionando a la vez, no se esperan ni chocan.
 */
export class PurgaInvitacionesPg implements RepositorioPurgaInvitaciones {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  retirarVencidas(vencidasAntes: Date, lote: number): Promise<number> {
    return this.ejecutor.ejecutar(SIN_CONTEXTO, async (tx) => {
      const { rows } = await tx.execute<{ retiradas: number }>(
        sql`SELECT plataforma.purgar_invitaciones(${vencidasAntes.toISOString()}::timestamptz,
                                                  ${lote}::int) AS retiradas`,
      );
      return Number(rows[0]?.retiradas ?? 0);
    });
  }
}
