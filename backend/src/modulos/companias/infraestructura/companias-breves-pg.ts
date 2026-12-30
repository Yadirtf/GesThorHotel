import { Nit } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { CompaniaBreve, CompaniasBreves } from '../aplicacion/puertos/companias-breves';
import type { Busqueda } from '../dominio/busqueda';
import { coincideCon, EN_EMPRESA, guardado } from './leer-companias-pg';

/** Solo lee el nombre, el NIT y si está archivada: lo demás ni siquiera sale de la base. */
export class CompaniasBrevesPg implements CompaniasBreves {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  async leer(contexto: ContextoEmpresa, companiaId: string): Promise<CompaniaBreve | null> {
    const [compania] = await this.consultar(contexto, sql`id = ${companiaId}`);
    return compania ?? null;
  }

  async varias(
    contexto: ContextoEmpresa,
    companiaIds: readonly string[],
  ): Promise<ReadonlyMap<string, CompaniaBreve>> {
    if (companiaIds.length === 0) return new Map();
    const ids = sql.param([...companiaIds]);
    const leidas = await this.consultar(contexto, sql`id = ANY(${ids}::uuid[])`);
    return new Map(leidas.map((c) => [c.companiaId, c]));
  }

  activas(
    contexto: ContextoEmpresa,
    busqueda: Busqueda,
    maximo: number,
  ): Promise<readonly CompaniaBreve[]> {
    return this.consultar(
      contexto,
      sql`NOT archivada AND ${coincideCon(busqueda)} ORDER BY nombre_busqueda, id LIMIT ${maximo}`,
    );
  }

  private consultar(contexto: ContextoEmpresa, donde: SQL): Promise<readonly CompaniaBreve[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<CompaniaBreve & Record<string, unknown>>(sql`
        SELECT id AS "companiaId", nit, razon_social AS "razonSocial", archivada
          FROM companias WHERE ${EN_EMPRESA} AND ${donde}`);
      return rows.map(({ companiaId, nit, razonSocial, archivada }) => ({
        companiaId,
        nit: guardado(Nit.deTexto(nit)).aTexto(),
        razonSocial,
        archivada,
      }));
    });
  }
}
