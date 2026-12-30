import { Dinero } from '@gesthor/dominio';
import { sql, type SQL } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { PosicionTurno } from '../aplicacion/puertos/caja';
import { type MotivoDiferencia, porMedio, type RenglonArqueo } from '../dominio/arqueo';
import type { Medio } from '../dominio/movimiento';
import type { TurnoCaja, TurnoConRecibido } from '../dominio/turno-caja';

type FilaTurno = Record<string, unknown> & {
  readonly id: string;
  readonly abiertoPor: string;
  readonly abiertoEn: string;
  readonly base: string;
  readonly cerradoPor: string | null;
  readonly cerradoEn: string | null;
};
type FilaArqueo = Record<string, unknown> & {
  readonly turnoId: string;
  readonly medio: Medio;
  readonly esperado: string;
  readonly contado: string;
  readonly motivo: MotivoDiferencia | null;
};
type FilaRecibido = Record<string, unknown> & {
  readonly turnoId: string;
  readonly medio: Medio;
  readonly suma: string;
};

const instante = (columna: SQL): SQL =>
  sql`to_char(${columna} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error('La base devolvió un monto ilegible');
  return leido.valor;
}

/** `resto` son las condiciones, el orden y el tope. */
export async function leerTurnos(tx: Transaccion, resto: SQL): Promise<readonly TurnoCaja[]> {
  const { rows } = await tx.execute<FilaTurno>(sql`
    SELECT id, abierto_por AS "abiertoPor", ${instante(sql`abierto_en`)} AS "abiertoEn", base::text,
           cerrado_por AS "cerradoPor", ${instante(sql`cerrado_en`)} AS "cerradoEn"
      FROM turnos_caja WHERE ${EN_SEDE} ${resto}`);
  const arqueos = await arqueosDe(
    tx,
    rows.filter((t) => t.cerradoEn).map((t) => t.id),
  );
  return rows.map(({ id, abiertoPor, abiertoEn, base, cerradoPor, cerradoEn }) => ({
    ...{ id, abiertoPor, abiertoEn: new Date(abiertoEn), base: dinero(base) },
    cierre:
      cerradoPor && cerradoEn
        ? { cerradoPor, cerradoEn: new Date(cerradoEn), renglones: arqueos.get(id) ?? [] }
        : null,
  }));
}

/** Sigue la lista de la más nueva a la más antigua. */
export const despuesDeTurno = (previo: PosicionTurno | null): SQL =>
  previo
    ? sql`AND (abierto_en, id) < (${previo.abiertoEn.toISOString()}::timestamptz, ${previo.id}::uuid)`
    : sql``;

export const enTurnos = (ids: readonly string[]): SQL =>
  sql`${EN_SEDE} AND turno_id = ANY (${`{${ids.join(',')}}`}::uuid[])`;

async function arqueosDe(
  tx: Transaccion,
  ids: readonly string[],
): Promise<ReadonlyMap<string, readonly RenglonArqueo[]>> {
  if (ids.length === 0) return new Map();
  const { rows } = await tx.execute<FilaArqueo>(sql`
    SELECT turno_id AS "turnoId", medio, esperado::text, contado::text, motivo
      FROM arqueos_caja WHERE ${enTurnos(ids)}
     ORDER BY array_position(ARRAY['efectivo', 'tarjeta', 'nequi', 'transferencia'], medio)`);
  return new Map(
    ids.map((id) => [
      id,
      rows
        .filter((r) => r.turnoId === id)
        .map(({ medio, esperado, contado, motivo }) => ({
          ...{ medio, esperado: dinero(esperado), contado: dinero(contado), motivo },
        })),
    ]),
  );
}

/** Lo que hoy suma cada caja por medio, de huéspedes y de empresas (#101), con las devoluciones y las anulaciones ya restadas. */
export async function conRecibido(
  tx: Transaccion,
  turnos: readonly TurnoCaja[],
): Promise<readonly TurnoConRecibido[]> {
  if (turnos.length === 0) return [];
  const suyos = enTurnos(turnos.map((t) => t.id));
  const { rows } = await tx.execute<FilaRecibido>(sql`
    SELECT turno_id AS "turnoId", medio, sum(monto)::text AS suma
      FROM (SELECT turno_id, medio, monto FROM movimientos_folio WHERE ${suyos}
             UNION ALL
            SELECT turno_id, medio, monto FROM pagos_compania WHERE ${suyos}) recibido
     GROUP BY turno_id, medio`);
  return turnos.map((turno) => ({
    turno,
    recibido: porMedio((medio) =>
      dinero(rows.find((r) => r.turnoId === turno.id && r.medio === medio)?.suma ?? '0.00'),
    ),
  }));
}
