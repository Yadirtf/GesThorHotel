import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { LectorMiPlan, PagoSinPlan } from '../aplicacion/puertos/mi-plan';
import type { ModoPago } from '../dominio/pago';
import { leerOrden } from './leer-ordenes-pg';
import { conPagoVivo } from './leer-otras-ordenes-pg';

/** El plan de un hotel es su última orden pagada con vigencia (#82): no se guarda en otro lado. */
export class MiPlanPg implements LectorMiPlan {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa, modo: ModoPago | null, ahora: Date) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const primera = async (consulta: ReturnType<typeof sql>): Promise<string | null> => {
        const { rows } = await tx.execute<{ id: string }>(consulta);
        return rows[0]?.id ?? null;
      };
      const contratada = await primera(sql`
        SELECT id FROM ordenes_plan
         WHERE empresa_id = public.app_empresa_id() AND estado = 'pagada' AND vigente_desde IS NOT NULL
         ORDER BY vigente_desde DESC LIMIT 1`);
      const ordenEnProceso =
        modo &&
        (await primera(sql`
          SELECT o.id FROM ordenes_plan o WHERE ${conPagoVivo(modo, ahora)}
           ORDER BY o.creada_en DESC LIMIT 1`));
      return {
        contratada: contratada === null ? null : await leerOrden(tx, contratada),
        ordenEnProceso,
        ultimoPago: modo && (await leerUltimoPago(tx, modo, ahora)),
      };
    });
  }
}

/** El último pago que ya terminó, solo si es reciente y no dejó un plan. Uno de prueba aprobado no le debe nada a nadie. */
async function leerUltimoPago(
  tx: Transaccion,
  modo: ModoPago,
  ahora: Date,
): Promise<PagoSinPlan | null> {
  const { rows } = await tx.execute<{
    ordenId: string;
    resultado: PagoSinPlan['resultado'] | null;
  }>(
    sql`
    SELECT o.id AS "ordenId",
           CASE WHEN o.estado = 'anulada' THEN 'devuelto'
                WHEN o.estado = 'pendiente' THEN 'rechazado'
                WHEN o.vigente_desde IS NULL AND p.modo = 'real' THEN 'sin-usar' END AS resultado
      FROM pagos_plan p
      JOIN ordenes_plan o ON o.empresa_id = p.empresa_id AND o.id = p.orden_id
     WHERE p.empresa_id = public.app_empresa_id() AND p.modo = ${modo}
       AND p.estado IN ('rechazado', 'aprobado', 'anulado')
       AND p.creado_en > ${ahora.toISOString()}::timestamptz - interval '30 days'
     ORDER BY p.creado_en DESC, p.referencia LIMIT 1`,
  );
  const [ultimo] = rows;
  return ultimo?.resultado ? { ordenId: ultimo.ordenId, resultado: ultimo.resultado } : null;
}
