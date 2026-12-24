import { sql } from 'drizzle-orm';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { RepartoDeCargo, Repartos } from '../dominio/reparto';

type Fila = Record<string, unknown> & {
  readonly version: number;
  readonly consumoId: string | null;
  readonly porcentajes: readonly number[];
};

/** De cada cargo, el último reparto (ADR-0028). */
export async function leerRepartos(tx: Transaccion, reservaId: string): Promise<Repartos> {
  const { rows } = await tx.execute<Fila>(sql`
    SELECT DISTINCT ON (consumo_id) version::int, consumo_id AS "consumoId",
           porcentajes::int[] AS porcentajes
      FROM repartos_folio WHERE ${EN_SEDE} AND reserva_id = ${reservaId}
     ORDER BY consumo_id, version DESC`);
  return {
    version: Math.max(0, ...rows.map((fila) => fila.version)),
    porCargo: new Map(rows.map((fila) => [fila.consumoId, fila.porcentajes])),
  };
}

export async function guardarRepartos(
  tx: Transaccion,
  reservaId: string,
  version: number,
  cargos: readonly RepartoDeCargo[],
): Promise<void> {
  const filas = cargos.map(
    ({ consumoId, porcentajes }) =>
      sql`(${LLAVE_SEDE}, ${reservaId}::uuid, ${version}::smallint, ${consumoId}::uuid,
        ${`{${porcentajes.join(',')}}`}::smallint[])`,
  );
  await tx.execute(sql`
    INSERT INTO repartos_folio (empresa_id, sede_id, reserva_id, version, consumo_id, porcentajes)
    VALUES ${sql.join(filas, sql`, `)}`);
}
