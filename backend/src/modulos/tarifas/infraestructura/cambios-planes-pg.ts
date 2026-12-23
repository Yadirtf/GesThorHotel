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
): Pick<CambiosTarifas, 'crearPlan' | 'ajustarPlan' | 'archivarPlan' | 'estaArchivado'> => ({
  crearPlan: ({ planId, nombre, suplemento, descuento, noReembolsable }) =>
    escribir(
      sql`INSERT INTO planes (empresa_id, sede_id, id, nombre, suplemento, descuento, no_reembolsable)
            VALUES (${LLAVE_SEDE}, ${planId}, ${nombre}, ${suplemento?.aTexto() ?? null}, ${descuento}, ${noReembolsable})`,
    ),
  ajustarPlan: ({ planId, suplemento, descuento }) =>
    escribir(
      sql`UPDATE planes SET suplemento = ${suplemento?.aTexto() ?? null}, descuento = ${descuento}
             WHERE ${EN_SEDE} AND id = ${planId}`,
    ),
  archivarPlan: (planId) =>
    escribir(sql`UPDATE planes SET archivado = true WHERE ${EN_SEDE} AND id = ${planId}`),
  async estaArchivado(planId) {
    const { rowCount } = await tx.execute(
      sql`SELECT 1 FROM planes WHERE ${EN_SEDE} AND id = ${planId} AND archivado`,
    );
    return rowCount === 1;
  },
});
