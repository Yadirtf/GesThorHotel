import { type SQL, sql } from 'drizzle-orm';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { CambiosTarifas } from '../aplicacion/puertos/tarifario';

/** Escribe justo esas filas (una, sin decirlo), o falla. */
export type Escribir = (consulta: SQL, filas?: number) => Promise<void>;

/** Escrituras de planes (#79) con gesthor_app: la base no deja cambiar uno archivado ni su nombre. */
export const cambiosDePlanes = (
  tx: Transaccion,
  escribir: Escribir,
): Pick<
  CambiosTarifas,
  'crearPlan' | 'ajustarPlan' | 'archivarPlan' | 'estaArchivado' | 'convenioDe' | 'cambiarConvenio'
> => ({
  crearPlan: ({ planId, nombre, suplemento, descuento, noReembolsable, convenio }) =>
    escribir(
      sql`INSERT INTO planes (empresa_id, sede_id, id, nombre, suplemento, descuento, no_reembolsable, convenio)
            VALUES (${LLAVE_SEDE}, ${planId}, ${nombre}, ${suplemento?.aTexto() ?? null}, ${descuento}, ${noReembolsable}, ${convenio})`,
    ),
  ajustarPlan: ({ planId, suplemento, descuento }) =>
    escribir(
      sql`UPDATE planes SET suplemento = ${suplemento?.aTexto() ?? null}, descuento = ${descuento}
             WHERE ${EN_SEDE} AND id = ${planId}`,
    ),
  async archivarPlan(planId) {
    const { rows } = await tx.execute<{ compania: string }>(
      sql`DELETE FROM convenios WHERE ${EN_SEDE} AND plan_id = ${planId} RETURNING compania_id AS compania`,
    );
    await escribir(sql`UPDATE planes SET archivado = true WHERE ${EN_SEDE} AND id = ${planId}`);
    return rows.map(({ compania }) => compania);
  },
  async estaArchivado(planId) {
    const { rowCount } = await tx.execute(
      sql`SELECT 1 FROM planes WHERE ${EN_SEDE} AND id = ${planId} AND archivado`,
    );
    return rowCount === 1;
  },
  async convenioDe(companiaId) {
    const { rows } = await tx.execute<{ plan: string }>(
      sql`SELECT plan_id AS plan FROM convenios WHERE ${EN_SEDE} AND compania_id = ${companiaId}`,
    );
    return rows[0]?.plan ?? null;
  },
  cambiarConvenio: (companiaId, planId) =>
    escribir(
      planId === null
        ? sql`DELETE FROM convenios WHERE ${EN_SEDE} AND compania_id = ${companiaId}`
        : sql`INSERT INTO convenios (empresa_id, sede_id, compania_id, plan_id)
              VALUES (${LLAVE_SEDE}, ${companiaId}, ${planId})
              ON CONFLICT (empresa_id, sede_id, compania_id) DO UPDATE SET plan_id = excluded.plan_id`,
    ),
});
