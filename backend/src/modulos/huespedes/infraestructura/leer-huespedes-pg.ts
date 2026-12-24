import type { TipoDocumento } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { CriterioBusqueda } from '../aplicacion/puertos/huespedes';
import type { Autorizacion, Canal } from '../dominio/autorizacion';
import type { Huesped } from '../dominio/huesped';
import type { Responsable } from '../dominio/responsable';

/** La empresa sale siempre del contexto de la transacción, nunca de lo que llega. */
export const EN_EMPRESA = sql`empresa_id = public.app_empresa_id()`;

interface FilaHuesped extends Record<string, unknown> {
  readonly huespedId: string;
  readonly nombres: string;
  readonly apellidos: string | null;
  readonly telefono: string | null;
  readonly tipo: TipoDocumento | null;
  readonly cifrado: Uint8Array | null;
  readonly indice: Uint8Array | null;
  readonly llave: string | null;
  readonly companiaId: string | null;
  readonly version: number;
  readonly numero: number;
  readonly decision: Autorizacion['decision'];
  readonly versionTexto: string;
  readonly responsable: number;
  readonly canal: Canal;
  readonly registradaEn: string | Date;
}

/** Cada huésped con la autorización que rige: la última. */
const huespedes = (condicion: SQL): SQL => sql`
  SELECT h.id AS "huespedId", h.nombres, h.apellidos, h.telefono, h.documento_tipo AS tipo,
         h.documento_cifrado AS cifrado, h.documento_indice AS indice, h.documento_llave AS llave, h.version,
         h.compania_id AS "companiaId",
         a.numero, a.decision, a.version_texto AS "versionTexto", a.responsable, a.canal,
         a.registrada_en AS "registradaEn"
    FROM huespedes h
    CROSS JOIN LATERAL (
      SELECT * FROM autorizaciones_huesped u
       WHERE u.empresa_id = h.empresa_id AND u.huesped_id = h.id
       ORDER BY u.numero DESC LIMIT 1) a
   WHERE h.empresa_id = public.app_empresa_id() AND ${condicion}`;

export async function leerHuesped(tx: Transaccion, huespedId: string): Promise<Huesped | null> {
  const { rows } = await tx.execute<FilaHuesped>(huespedes(sql`h.id = ${huespedId}`));
  return rows[0] ? aHuesped(rows[0]) : null;
}

/** UNION, para que cada rama use su índice. */
export async function buscarHuespedes(
  tx: Transaccion,
  { indices, telefono }: CriterioBusqueda,
  maximo: number,
): Promise<readonly Huesped[]> {
  const { rows } = await tx.execute<FilaHuesped>(sql`${huespedes(sql`h.id IN (
      SELECT id FROM huespedes WHERE ${EN_EMPRESA} AND documento_indice = ANY(${sql.param(indices)}::bytea[])
      UNION
      SELECT id FROM huespedes WHERE ${EN_EMPRESA} AND telefono = ${telefono}::text)`)}
    ORDER BY h.nombres, h.id LIMIT ${maximo}`);
  return rows.map(aHuesped);
}

/**
 * Primero se eligen, leyendo solo el índice, y después se trae la ficha de esos pocos: con 10.000 huéspedes son
 * milisegundos. Quien retiró su autorización se descarta antes de contar, o `maximo` no diría si hay más.
 */
export async function buscarPorNombre(
  tx: Transaccion,
  palabras: readonly string[],
  maximo: number,
): Promise<readonly Huesped[]> {
  const coincide = palabras.map((palabra) => {
    const buscada = sql`public.nombre_para_buscar(${palabra}::text)`;
    // Una palabra que se queda sin letras coincidiría con todos.
    return sql`${buscada} <> ' ' AND strpos(b.nombre_busqueda, ${buscada}) > 0`;
  });
  const { rows } = await tx.execute<FilaHuesped>(sql`
    WITH elegidos AS MATERIALIZED (
      SELECT b.id, b.nombre_busqueda FROM huespedes b
       WHERE b.empresa_id = public.app_empresa_id() AND ${sql.join(coincide, sql` AND `)}
         AND (SELECT u.decision FROM autorizaciones_huesped u
               WHERE u.empresa_id = b.empresa_id AND u.huesped_id = b.id
               ORDER BY u.numero DESC LIMIT 1) = 'otorgada'
       ORDER BY b.nombre_busqueda, b.id LIMIT ${maximo})
    ${huespedes(sql`h.id IN (SELECT id FROM elegidos)`)}
    ORDER BY h.nombre_busqueda, h.id`);
  return rows.map(aHuesped);
}

export async function leerResponsable(tx: Transaccion): Promise<Responsable | null> {
  const { rows } = await tx.execute<Responsable & Record<string, unknown>>(sql`
    SELECT numero, razon_social AS "razonSocial", nit, correo, telefono
      FROM responsables_datos WHERE ${EN_EMPRESA} ORDER BY numero DESC LIMIT 1`);
  return rows[0] ?? null;
}

function aHuesped(fila: FilaHuesped): Huesped {
  const { huespedId, nombres, apellidos, telefono, version, companiaId } = fila;
  const { tipo, cifrado, indice, llave } = fila;
  const { numero, decision, versionTexto, responsable, canal, registradaEn } = fila;
  return {
    huespedId,
    nombres,
    apellidos,
    telefono,
    documento: tipo && cifrado && indice && llave ? { tipo, cifrado, indice, llave } : null,
    companiaId,
    version,
    autorizacion: {
      numero,
      decision,
      versionTexto,
      responsable,
      canal,
      registradaEn: new Date(registradaEn),
    },
  };
}
