import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type {
  LectorDeCartera,
  PosicionTraslado,
  RenglonDeCartera,
  SaldoDeCompania,
} from '../aplicacion/puertos/cartera';
import type { MotivoDeTraslado } from '../dominio/traslado';
import { deudaDe, dinero } from './traslados-pg';

type Fila = Record<string, unknown> & {
  readonly id: string;
  readonly sedeId: string;
  readonly reservaId: string;
  readonly cuenta: number;
  readonly monto: string;
  readonly registradoEn: string;
  readonly registradoPor: string;
  readonly deshechoEn: string | null;
  readonly deshechoPor: string;
  readonly motivo: MotivoDeTraslado;
};
const EN_EMPRESA = sql`t.empresa_id = public.app_empresa_id()`;
const UTC = sql`'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;

/** Las sedes las limita RLS: las del contexto. */
export class LectorCarteraPg implements LectorDeCartera {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  saldos(contexto: ContextoEmpresa, maximo: number): Promise<readonly SaldoDeCompania[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ companiaId: string; saldo: string }>(sql`
        SELECT t.compania_id AS "companiaId", sum(t.monto)::text AS saldo
          FROM traslados_folio t WHERE ${EN_EMPRESA}
         GROUP BY t.compania_id HAVING sum(t.monto) <> 0
         ORDER BY sum(t.monto) DESC, t.compania_id LIMIT ${maximo}`);
      return rows.map(({ companiaId, saldo }) => ({ companiaId, saldo: dinero(saldo) }));
    });
  }

  deCompania(
    contexto: ContextoEmpresa,
    companiaId: string,
    { despuesDe, cuantos }: { despuesDe: PosicionTraslado | null; cuantos: number },
  ) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const desde = despuesDe
        ? sql`AND (t.registrado_en, t.id) < (${despuesDe.registradoEn.toISOString()}::timestamptz, ${despuesDe.id}::uuid)`
        : sql``;
      const { rows } = await tx.execute<Fila>(sql`
        SELECT t.id, t.sede_id AS "sedeId", t.reserva_id AS "reservaId", t.cuenta::int, t.monto::text,
               to_char(t.registrado_en AT TIME ZONE 'UTC', ${UTC}) AS "registradoEn", t.registrado_por AS "registradoPor",
               to_char(d.registrado_en AT TIME ZONE 'UTC', ${UTC}) AS "deshechoEn",
               d.registrado_por AS "deshechoPor", d.motivo
          FROM traslados_folio t
          LEFT JOIN traslados_folio d ON d.empresa_id = t.empresa_id AND d.anula_id = t.id
         WHERE ${EN_EMPRESA} AND t.compania_id = ${companiaId} AND t.anula_id IS NULL ${desde}
         ORDER BY t.registrado_en DESC, t.id DESC LIMIT ${cuantos}`);
      const { rows: sumas } = await tx.execute<{ saldo: string }>(sql`
        SELECT coalesce(sum(t.monto), 0)::text AS saldo FROM traslados_folio t
         WHERE ${EN_EMPRESA} AND t.compania_id = ${companiaId}`);
      return {
        renglones: rows.map(aRenglon),
        saldo: dinero(sumas[0]?.saldo ?? ''),
        saldoDelHotel: await deudaDe(tx, companiaId),
      };
    });
  }
}

const aRenglon = (f: Fila): RenglonDeCartera => ({
  ...{ id: f.id, sedeId: f.sedeId, reservaId: f.reservaId, cuenta: f.cuenta },
  ...{ monto: dinero(f.monto), registradoEn: new Date(f.registradoEn) },
  registradoPor: f.registradoPor,
  deshecho:
    f.deshechoEn === null
      ? null
      : { en: new Date(f.deshechoEn), por: f.deshechoPor, motivo: f.motivo },
});
