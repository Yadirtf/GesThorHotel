import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { CuentaDeReserva } from '../../reservas';
import type { LectorDeGarantias } from '../aplicacion/puertos/garantias';

/** Lo vendido se lo pide a reservas; aquí solo mira qué cuentas tienen pagos (ADR-0024). */
export class LectorGarantiasPg implements LectorDeGarantias {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly cuentas: CuentaDeReserva,
  ) {}

  leer(contexto: ContextoEmpresa, hoy: Fecha) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const reservas = await this.cuentas.porLlegar(compartir(tx), hoy);
      return {
        reservas,
        conPago: await conPago(
          tx,
          reservas.map((r) => r.reservaId),
        ),
      };
    });
  }
}

/** Una anulación o una devolución resta: si era el único pago, la suma vuelve a cero. */
async function conPago(tx: Transaccion, ids: readonly string[]): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set();
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT reserva_id AS id FROM movimientos_folio
     WHERE ${EN_SEDE} AND reserva_id = ANY(${sql.param(ids)}::uuid[]) AND tipo = 'pago'
     GROUP BY reserva_id HAVING sum(monto) > 0`);
  return new Set(rows.map(({ id }) => id));
}
