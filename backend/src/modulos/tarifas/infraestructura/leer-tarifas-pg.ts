import { Dinero, type Fecha, leerFecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { Plan, PorPersonas, PrecioTipo, Tarifario } from '../dominio/tarifario';

interface FilaPrecio {
  readonly tipoId: string;
  readonly precio: string;
  readonly una: string | null;
  readonly incluidas: number | null;
  readonly adicional: string | null;
}
interface FilaTemporada {
  readonly temporadaId: string;
  readonly nombre: string;
  readonly desde: string;
  readonly hasta: string;
  readonly estanciaMinima: number | null;
}
interface FilaPlan extends Omit<Plan, 'suplemento'> {
  readonly suplemento: string | null;
}
interface Filas extends Record<string, unknown> {
  readonly base: readonly FilaPrecio[];
  readonly temporadas: readonly FilaTemporada[];
  readonly precios: readonly (FilaPrecio & { readonly temporadaId: string })[];
  readonly planes: readonly FilaPlan[];
}

/**
 * Todo en una sentencia, para que un precio nunca cite una temporada que no llegó. El precio sale como texto: un
 * numeric dentro de jsonb llegaría como number de JavaScript. Las fechas en jsonb ya son AAAA-MM-DD.
 */
const PRECIO = sql`'tipoId', tipo_id, 'precio', precio::text, 'una', precio_una::text,
              'incluidas', personas_incluidas, 'adicional', precio_adicional::text`;

const TARIFAS = sql`
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object(${PRECIO})), '[]')
       FROM tarifas_base WHERE ${EN_SEDE}) AS base,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('temporadaId', id, 'nombre', nombre, 'desde', desde,
              'hasta', hasta, 'estanciaMinima', estancia_minima)), '[]')
       FROM temporadas WHERE ${EN_SEDE}) AS temporadas,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('temporadaId', temporada_id, ${PRECIO})), '[]')
       FROM precios_temporada WHERE ${EN_SEDE}) AS precios,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('planId', id, 'nombre', nombre, 'suplemento', suplemento::text,
              'descuento', descuento, 'noReembolsable', no_reembolsable)), '[]')
       FROM planes WHERE ${EN_SEDE} AND NOT archivado) AS planes`;

export async function leerTarifas(tx: Transaccion): Promise<Tarifario> {
  const { rows } = await tx.execute<Filas>(TARIFAS);
  const [filas] = rows;
  if (!filas) throw new Error('Las tarifas no devolvieron su fila');
  return {
    base: filas.base.map(aPrecio),
    temporadas: filas.temporadas.map(({ temporadaId, nombre, desde, hasta, estanciaMinima }) => ({
      temporadaId,
      nombre,
      desde: aFecha(desde),
      hasta: aFecha(hasta),
      estanciaMinima,
      precios: filas.precios.filter((p) => p.temporadaId === temporadaId).map(aPrecio),
    })),
    planes: filas.planes.map(({ suplemento, ...plan }) => ({
      ...plan,
      suplemento: suplemento === null ? null : aDinero(suplemento),
    })),
  };
}

const aPrecio = (fila: FilaPrecio): PrecioTipo => ({
  tipoId: fila.tipoId,
  precio: aDinero(fila.precio),
  porPersonas: aPorPersonas(fila),
});

function aPorPersonas({ una, incluidas, adicional }: FilaPrecio): PorPersonas | null {
  if (una === null && adicional === null) return null;
  return {
    una: una === null ? null : aDinero(una),
    adicional:
      incluidas === null || adicional === null ? null : { incluidas, precio: aDinero(adicional) },
  };
}

function aDinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error('La base devolvió un precio ilegible');
  return leido.valor;
}

function aFecha(texto: string): Fecha {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error('La base devolvió una fecha ilegible');
  return fecha;
}
