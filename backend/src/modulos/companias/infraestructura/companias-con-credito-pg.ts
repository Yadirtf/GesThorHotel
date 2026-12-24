import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { CompaniasConCredito } from '../aplicacion/puertos/companias-con-credito';
import { EN_EMPRESA } from './leer-companias-pg';

export class CompaniasConCreditoPg implements CompaniasConCredito {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  async leer(
    contexto: ContextoEmpresa,
    companiaIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (companiaIds.length === 0) return new Set();
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ id: string }>(sql`
        SELECT id FROM companias
         WHERE ${EN_EMPRESA} AND id = ANY(${sql.param(companiaIds)}::uuid[]) AND plazo_dias IS NOT NULL`);
      return new Set(rows.map(({ id }) => id));
    });
  }
}
