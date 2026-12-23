import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { PagosPorReferencia, PagoUbicado } from '../aplicacion/puertos/pagos-por-referencia';

/**
 * De quién es un pago cuando aún no se sabe la empresa (#76). Solo por plataforma.pago_por_referencia: una referencia
 * exacta a la vez, y son 128 bits al azar.
 */
export class PagosPorReferenciaPg implements PagosPorReferencia {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  ubicar(referencia: string): Promise<PagoUbicado | null> {
    return this.ejecutor.ejecutar({ cuentaId: null, empresaId: null }, async (tx) => {
      const { rows } = await tx.execute<PagoUbicado & Record<string, unknown>>(sql`
        SELECT empresa_id AS "empresaId", orden_id AS "ordenId", sede_id AS "sedeId", cuenta_id AS "usuarioId"
          FROM plataforma.pago_por_referencia(${referencia})`);
      return rows[0] ?? null;
    });
  }
}
