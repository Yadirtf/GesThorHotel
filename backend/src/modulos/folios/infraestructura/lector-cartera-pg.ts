import { sql, type SQL } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type {
  LectorDeCartera,
  PosicionCartera,
  RenglonDeCartera,
  SaldoDeCompania,
} from '../aplicacion/puertos/cartera';
import { deudaDe, deudaVisible, dinero } from './deuda-pg';
import { aRenglon, type FilaRenglon } from './renglon-de-cartera';

const UTC = sql`'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;

/** Las sedes las limita RLS: las del contexto. */
export class LectorCarteraPg implements LectorDeCartera {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  saldos(contexto: ContextoEmpresa, maximo: number): Promise<readonly SaldoDeCompania[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ companiaId: string; saldo: string }>(sql`
        SELECT d.compania_id AS "companiaId", sum(d.valor)::text AS saldo
          FROM deudas_compania d WHERE d.empresa_id = public.app_empresa_id()
         GROUP BY d.compania_id
         ORDER BY sum(d.valor) DESC, d.compania_id LIMIT ${maximo}`);
      return rows.map(({ companiaId, saldo }) => ({ companiaId, saldo: dinero(saldo) }));
    });
  }

  deCompania(
    contexto: ContextoEmpresa,
    companiaId: string,
    pagina: { despuesDe: PosicionCartera | null; cuantos: number },
  ) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<FilaRenglon>(
        renglones(companiaId, contexto.usuarioId, pagina),
      );
      const { saldo, enSede } = await deudaVisible(tx, companiaId);
      return {
        renglones: rows.map((f): RenglonDeCartera => aRenglon(f)),
        ...{ saldo, saldoEnSede: enSede, saldoDelHotel: await deudaDe(tx, companiaId) },
      };
    });
  }
}

/** Cada tabla da su página por su índice, y de las dos sale una. */
function renglones(
  companiaId: string,
  usuarioId: string,
  { despuesDe, cuantos }: { despuesDe: PosicionCartera | null; cuantos: number },
): SQL {
  const desde = despuesDe
    ? sql`AND (o.registrado_en, o.id) < (${despuesDe.registradoEn.toISOString()}::timestamptz, ${despuesDe.id}::uuid)`
    : sql``;
  const suyos = sql`o.empresa_id = public.app_empresa_id() AND o.compania_id = ${companiaId}
             AND o.anula_id IS NULL ${desde}
           ORDER BY o.registrado_en DESC, o.id DESC LIMIT ${cuantos}`;
  const comunes = sql`o.id, o.sede_id, o.monto, o.registrado_en, o.registrado_por,
                 d.registrado_en AS deshecho_en, d.registrado_por AS deshecho_por, d.motivo`;
  return sql`
    SELECT r.id, r.sede_id AS "sedeId", r.monto::text, r.reserva_id AS "reservaId", r.cuenta, r.medio, r.retencion,
           to_char(r.registrado_en AT TIME ZONE 'UTC', ${UTC}) AS "registradoEn", r.registrado_por AS "registradoPor",
           to_char(r.deshecho_en AT TIME ZONE 'UTC', ${UTC}) AS "deshechoEn", r.deshecho_por AS "deshechoPor", r.motivo,
           EXISTS (SELECT 1 FROM turnos_caja t WHERE t.empresa_id = public.app_empresa_id() AND t.sede_id = r.sede_id
                      AND t.id = r.turno_id AND t.abierto_por = ${usuarioId}) AS "enSuCaja"
      FROM ((SELECT ${comunes}, o.reserva_id, o.cuenta::int, NULL::text AS medio, NULL::text AS retencion, NULL::uuid AS turno_id
               FROM traslados_folio o
               LEFT JOIN traslados_folio d ON d.empresa_id = o.empresa_id AND d.anula_id = o.id
              WHERE ${suyos})
            UNION ALL
            (SELECT ${comunes}, NULL::uuid, NULL::int, o.medio, o.retencion, o.turno_id
               FROM pagos_compania o
               LEFT JOIN pagos_compania d ON d.empresa_id = o.empresa_id AND d.anula_id = o.id
              WHERE ${suyos})) r
     ORDER BY r.registrado_en DESC, r.id DESC LIMIT ${cuantos}`;
}
