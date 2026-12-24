import { Dinero, Nit, type Resultado } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Busqueda } from '../dominio/busqueda';
import type { Compania } from '../dominio/compania';

export const EN_EMPRESA = sql`empresa_id = public.app_empresa_id()`;

interface Fila extends Record<string, unknown> {
  readonly companiaId: string;
  readonly nit: string;
  readonly razonSocial: string;
  readonly correo: string | null;
  readonly telefono: string | null;
  readonly plazoDias: number | null;
  readonly cupo: string | null;
  readonly archivada: boolean;
  readonly version: number;
}

const COLUMNAS = sql`id AS "companiaId", nit, razon_social AS "razonSocial", correo, telefono,
  plazo_dias AS "plazoDias", cupo::text AS cupo, archivada, version`;

export async function leerUna(tx: Transaccion, donde: SQL): Promise<Compania | null> {
  const { rows } = await tx.execute<Fila>(
    sql`SELECT ${COLUMNAS} FROM companias WHERE ${EN_EMPRESA} AND ${donde}`,
  );
  return rows[0] ? aCompania(rows[0]) : null;
}

/** Por el comienzo del NIT o de las palabras del nombre. */
export function coincideCon({ nit, palabras }: Busqueda): SQL {
  const enElNombre = palabras.map(
    (palabra) =>
      sql`strpos(nombre_busqueda, rtrim(public.nombre_para_buscar(${palabra}::text))) > 0`,
  );
  const porNombre = enElNombre.length > 0 ? sql`(${sql.join(enElNombre, sql` AND `)})` : sql`true`;
  return nit === null ? porNombre : sql`(starts_with(nit, ${nit}) OR ${porNombre})`;
}

export async function buscarCompanias(
  tx: Transaccion,
  { archivadas, ...busqueda }: Busqueda & { readonly archivadas: boolean },
  maximo: number,
): Promise<readonly Compania[]> {
  const { rows } = await tx.execute<Fila>(sql`
    SELECT ${COLUMNAS} FROM companias
     WHERE ${sql.join([EN_EMPRESA, sql`archivada = ${archivadas}`, coincideCon(busqueda)], sql` AND `)}
     ORDER BY nombre_busqueda, id LIMIT ${maximo}`);
  return rows.map(aCompania);
}

function aCompania({ nit, plazoDias, cupo, ...fila }: Fila): Compania {
  const { companiaId, razonSocial, correo, telefono, archivada, version } = fila;
  return {
    companiaId,
    nit: guardado(Nit.deTexto(nit)),
    razonSocial,
    correo,
    telefono,
    credito:
      plazoDias === null
        ? null
        : { plazoDias, cupo: cupo === null ? null : guardado(Dinero.deTexto(cupo)) },
    archivada,
    version,
  };
}

/** La base ya validó lo guardado: si no se entiende, algo se rompió. */
export function guardado<T>(leido: Resultado<T, unknown>): T {
  if (!leido.ok) throw new Error('Una compañía guardada no se puede leer');
  return leido.valor;
}
