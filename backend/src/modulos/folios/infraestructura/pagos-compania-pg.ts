import { sql } from 'drizzle-orm';
import { traducirChoques } from '../../../compartido/infraestructura/base-datos/choques';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type {
  ComoPago,
  MotivoDeAnular,
  PagoGuardado,
  PagoNuevo,
} from '../dominio/lo-que-paga-una-empresa';
import { dinero } from './deuda-pg';

/** Con los bloqueos tomados casi nunca pasan: son el respaldo de la base (0056). */
export const CHOQUES_PAGO_COMPANIA = {
  // El id ya existe en otra sede del hotel, que desde aquí no se ve.
  pagos_compania_pkey: 'folio.id_en_uso',
  pagos_compania_una_anulacion: 'folio.ya_anulado',
  pagos_compania_sin_caja: 'folio.caja_cerrada',
  pagos_compania_sede_inactiva: 'folio.sede_inactiva',
  companias_saldo_a_favor: 'folio.pago_mayor_a_la_deuda',
  companias_retencion_excesiva: 'folio.retencion_excesiva',
  companias_archivada_debe: 'folio.pago_de_archivada',
} as const;

type Fila = Record<string, unknown> &
  ComoPago & {
    readonly id: string;
    readonly companiaId: string;
    readonly monto: string;
    readonly anulaId: string | null;
    readonly motivo: MotivoDeAnular | null;
    readonly anuladoPor: MotivoDeAnular | null;
  };

export async function leerPago(tx: Transaccion, id: string): Promise<PagoGuardado | null> {
  const { rows } = await tx.execute<Fila>(sql`
    SELECT p.id, p.compania_id AS "companiaId", p.monto::text, p.medio, p.retencion, p.anula_id AS "anulaId", p.motivo,
           (SELECT a.motivo FROM pagos_compania a
             WHERE a.empresa_id = p.empresa_id AND a.anula_id = p.id) AS "anuladoPor"
      FROM pagos_compania p WHERE ${EN_SEDE} AND p.id = ${id}`);
  const [fila] = rows;
  if (!fila) return null;
  const { monto, anulaId, motivo, ...pago } = fila;
  return {
    ...pago,
    monto: dinero(monto),
    anulacion: anulaId && motivo ? { anulaId, motivo } : null,
  };
}

/** La caja, la hora y quién lo anotó los pone la base. */
export async function guardarPago(tx: Transaccion, p: PagoNuevo): Promise<void> {
  await traducirChoques(
    tx.execute(sql`
      INSERT INTO pagos_compania (empresa_id, sede_id, id, compania_id, monto, medio, retencion, anula_id, motivo)
      VALUES (${LLAVE_SEDE}, ${p.id}, ${p.companiaId}, ${p.monto.aTexto()}, ${p.medio}, ${p.retencion},
        ${p.anulacion?.anulaId ?? null}, ${p.anulacion?.motivo ?? null})`),
    CHOQUES_PAGO_COMPANIA,
  );
}
