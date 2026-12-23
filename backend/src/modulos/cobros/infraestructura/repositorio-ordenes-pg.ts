import { type SQL, sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { CambiosOrden, RepositorioOrdenes } from '../aplicacion/puertos/ordenes';
import type { Orden, OrdenNueva } from '../dominio/orden';
import { EN_EMPRESA, leerOrden } from './leer-ordenes-pg';
import { leerOtras } from './leer-otras-ordenes-pg';

/** Órdenes y pagos del plan (#75) con gesthor_app: RLS por empresa. */
export class RepositorioOrdenesPg implements RepositorioOrdenes {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  crear(contexto: ContextoEmpresa, nueva: OrdenNueva): Promise<Orden> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      await insertar(tx, nueva);
      const orden = await leerOrden(tx, nueva.ordenId);
      if (!orden) throw new Error('La orden no quedó guardada');
      return orden;
    });
  }

  leer(contexto: ContextoEmpresa, ordenId: string): Promise<Orden | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerOrden(tx, ordenId),
    );
  }

  cambiar<T>(
    contexto: ContextoEmpresa,
    ordenId: string,
    trabajo: (cambios: CambiosOrden) => Promise<T>,
  ): Promise<T | null> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      // Toda la empresa, no solo la orden: dos planes no se pagan ni se activan a la vez. Va en su propia sentencia
      // para leer después lo que dejó el otro cambio.
      const llave = `ordenes_plan:${contexto.empresaId}`;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`);
      // Durante un despliegue, la versión anterior solo bloquea la orden.
      await tx.execute(
        sql`SELECT 1 FROM ordenes_plan WHERE ${EN_EMPRESA} AND id = ${ordenId} FOR UPDATE`,
      );
      const orden = await leerOrden(tx, ordenId);
      return orden ? trabajo(cambiosEn(tx, orden)) : null;
    });
  }
}

async function insertar(tx: Transaccion, o: OrdenNueva): Promise<void> {
  const { rowCount } = await tx.execute(sql`
    INSERT INTO ordenes_plan (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva)
    VALUES (public.app_empresa_id(), ${o.ordenId}, ${o.ofertaNumero}, ${o.planId}, ${o.catalogoVersion},
            ${o.subtotal.aTexto()}, ${o.iva.aTexto()})
    ON CONFLICT DO NOTHING`);
  if (rowCount !== 1) return;
  await tx.execute(sql`
    INSERT INTO orden_plan_sedes (empresa_id, orden_id, numero, sede_id, habitaciones, modulos)
    SELECT public.app_empresa_id(), ${o.ordenId}, s.numero, (s.sede->>'sedeId')::uuid, (s.sede->>'habitaciones')::smallint,
           ARRAY(SELECT jsonb_array_elements_text(s.sede->'modulos'))
      FROM jsonb_array_elements(${JSON.stringify(o.sedes)}::jsonb) WITH ORDINALITY AS s (sede, numero)`);
}

function cambiosEn(tx: Transaccion, orden: Orden): CambiosOrden {
  const escribirUna = async (consulta: SQL): Promise<void> => {
    const { rowCount } = await tx.execute(consulta);
    if (rowCount !== 1) throw new Error(`Se esperaba cambiar 1 fila, no ${rowCount ?? 0}`);
  };
  return {
    orden,
    otras: (modo, ahora) => leerOtras(tx, orden.ordenId, modo, ahora),
    abrirPago: ({ referencia, modo, creadoEn, venceEn }) =>
      escribirUna(sql`INSERT INTO pagos_plan (empresa_id, referencia, orden_id, modo, creado_en, vence_en)
        VALUES (public.app_empresa_id(), ${referencia}, ${orden.ordenId}, ${modo}, ${creadoEn}, ${venceEn})`),
    resolverPago: ({ referencia, id, estado }) =>
      escribirUna(sql`UPDATE pagos_plan SET estado = ${estado}, transaccion_id = ${id}
        WHERE ${EN_EMPRESA} AND orden_id = ${orden.ordenId} AND referencia = ${referencia}`),
    cambiarEstado: (estado, vigencia) =>
      escribirUna(sql`UPDATE ordenes_plan SET estado = ${estado},
        vigente_desde = ${vigencia?.desde ?? null}::date, vigente_hasta = ${vigencia?.hasta ?? null}::date
        WHERE ${EN_EMPRESA} AND id = ${orden.ordenId}`),
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}
