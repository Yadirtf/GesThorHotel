import { Dinero, type Fecha } from '@gesthor/dominio';
import { type SQL, sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { ReservaConCondiciones } from '../aplicacion/puertos/reservas';
import type { Condiciones, Motivo } from '../dominio/cancelacion';
import type { Grupo } from '../dominio/grupo';
import type { Reserva } from '../dominio/reserva';

/** De un LEFT JOIN con grupos. */
export interface ColumnasDeGrupo extends Record<string, unknown> {
  readonly grupoId: string | null;
  readonly grupoNumero: number | null;
  readonly responsableId: string | null;
  /** La que responde por el grupo; la de una reserva suelta va aparte. */
  readonly grupoCompaniaId: string | null;
}
interface FilaReserva extends ColumnasDeGrupo {
  readonly reservaId: string;
  readonly numero: number;
  readonly tipoId: string;
  readonly personas: number;
  readonly huespedId: string | null;
  readonly planId: string | null;
  readonly companiaId: string | null;
  readonly noReembolsable: boolean;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly total: string;
  readonly motivo: Motivo | null;
  readonly penalidad: string | null;
  readonly llegadaId: string | null;
  readonly alojadoId: string | null;
  readonly primeraNoche: Fecha | null;
  readonly registradaEn: string | null;
  readonly salidaId: string | null;
  readonly salioEn: string | null;
}

/**
 * Primero se eligen las reservas y solo a esas se les suman las noches: una sede con años de historia no se lee
 * entera. El total va como texto, para no pasar por number.
 */
export const reservas = (resto: SQL): SQL => sql`
  WITH r AS MATERIALIZED (
    SELECT * FROM reservas
     WHERE empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id() ${resto}
  )
  SELECT r.id AS "reservaId", r.numero, r.tipo_id AS "tipoId", r.personas, r.huesped_id AS "huespedId",
         r.plan_id AS "planId", r.compania_id AS "companiaId", r.no_reembolsable_desde IS NOT NULL AS "noReembolsable",
         r.grupo_id AS "grupoId", g.numero AS "grupoNumero", g.huesped_id AS "responsableId",
         g.compania_id AS "grupoCompaniaId",
         e.entrada::text, e.salida::text, c.motivo, c.penalidad::text,
         l.id AS "llegadaId", l.huesped_id AS "alojadoId", l.primera_noche::text AS "primeraNoche",
         to_char(l.registrada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "registradaEn",
         s.id AS "salidaId", to_char(s.registrada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "salioEn",
         (SELECT sum(n.precio)::text FROM noches_reserva n
           WHERE n.empresa_id = r.empresa_id AND n.sede_id = r.sede_id AND n.reserva_id = r.id) AS total
    FROM r
    JOIN estadias e ON e.empresa_id = r.empresa_id AND e.sede_id = r.sede_id AND e.reserva_id = r.id
    LEFT JOIN llegadas l ON l.empresa_id = e.empresa_id AND l.id = e.llegada_id
    LEFT JOIN salidas s ON s.empresa_id = e.empresa_id AND s.id = e.salida_id
    LEFT JOIN grupos g ON g.empresa_id = r.empresa_id AND g.sede_id = r.sede_id AND g.id = r.grupo_id
    LEFT JOIN cancelaciones c
      ON c.empresa_id = r.empresa_id AND c.sede_id = r.sede_id AND c.reserva_id = r.id
   ORDER BY r.numero DESC`;

export async function leerReserva(tx: Transaccion, reservaId: string): Promise<Reserva | null> {
  const { rows } = await tx.execute<FilaReserva>(reservas(sql`AND id = ${reservaId}`));
  return rows[0] ? aReserva(rows[0]) : null;
}

/** Las que existan con esos ids. */
export async function leerVarias(
  tx: Transaccion,
  ids: readonly string[],
): Promise<readonly Reserva[]> {
  const { rows } = await tx.execute<FilaReserva>(
    reservas(sql`AND id = ANY(${sql.param(ids)}::uuid[])`),
  );
  return rows.map(aReserva);
}

/** Por número, también las canceladas. */
export async function leerDeGrupo(tx: Transaccion, grupoId: string): Promise<readonly Reserva[]> {
  const { rows } = await tx.execute<FilaReserva>(reservas(sql`AND grupo_id = ${grupoId}`));
  return rows.map(aReserva).reverse();
}

export async function leerPorNumero(tx: Transaccion, numero: number): Promise<Reserva | null> {
  const { rows } = await tx.execute<FilaReserva>(reservas(sql`AND numero = ${numero}`));
  return rows[0] ? aReserva(rows[0]) : null;
}

/** La reserva con las condiciones de su propia política (#95), no de la vigente. */
export async function leerParaCancelar(
  tx: Transaccion,
  reservaId: string,
): Promise<ReservaConCondiciones | null> {
  return (await leerVariasParaCancelar(tx, [reservaId]))[0] ?? null;
}

/** Las que existan con esos ids, sin un orden. */
export async function leerVariasParaCancelar(
  tx: Transaccion,
  ids: readonly string[],
): Promise<readonly ReservaConCondiciones[]> {
  const leidas = await leerVarias(tx, ids);
  if (leidas.length === 0) return [];
  const { rows } = await tx.execute<
    Condiciones & { id: string; numero: number } & Record<string, unknown>
  >(sql`
    SELECT r.id, p.numero, to_char(p.hora_entrada, 'HH24:MI') AS "horaEntrada",
           p.dias_cancelacion_gratis AS "diasCancelacionGratis",
           r.no_reembolsable_desde::text AS "noReembolsableDesde"
      FROM reservas r
      JOIN politicas_sede p
        ON p.empresa_id = r.empresa_id AND p.sede_id = r.sede_id AND p.numero = r.politica
     WHERE r.empresa_id = public.app_empresa_id() AND r.sede_id = public.app_sede_id()
       AND r.id = ANY(${sql.param(ids)}::uuid[])`);
  const porId = new Map(rows.map(({ id, ...politica }) => [id, politica]));
  return leidas.map((reserva) => {
    const suya = porId.get(reserva.reservaId);
    if (!suya) throw new Error('La reserva no tiene su política');
    const { numero: politica, ...condiciones } = suya;
    return { reserva, politica, condiciones };
  });
}

/** Sin la condición del cursor en la primera página: comparar con null no usaría bien el índice. */
export async function leerUltimas(
  tx: Transaccion,
  antesDe: number | null,
  maximo: number,
): Promise<readonly Reserva[]> {
  const desde = antesDe === null ? sql`` : sql`AND numero < ${antesDe}`;
  const { rows } = await tx.execute<FilaReserva>(
    reservas(sql`${desde} ORDER BY numero DESC LIMIT ${maximo}`),
  );
  return rows.map(aReserva);
}

function aReserva({
  total,
  motivo,
  penalidad,
  grupoId,
  grupoNumero,
  responsableId,
  grupoCompaniaId,
  llegadaId,
  alojadoId,
  primeraNoche,
  registradaEn,
  salidaId,
  salioEn,
  ...fila
}: FilaReserva): Reserva {
  return {
    ...fila,
    grupo: aGrupo({ grupoId, grupoNumero, responsableId, grupoCompaniaId }),
    total: aDinero(total),
    cancelacion:
      motivo === null || penalidad === null ? null : { motivo, penalidad: aDinero(penalidad) },
    llegada:
      llegadaId === null || primeraNoche === null || registradaEn === null
        ? null
        : {
            ...{ llegadaId, primeraNoche, huespedId: alojadoId },
            registradaEn: new Date(registradaEn),
          },
    cierre:
      salidaId === null || salioEn === null ? null : { salidaId, registradaEn: new Date(salioEn) },
  };
}

export const aGrupo = ({
  grupoId,
  grupoNumero: numero,
  responsableId,
  grupoCompaniaId: companiaId,
}: ColumnasDeGrupo): Grupo | null =>
  grupoId === null || numero === null ? null : { grupoId, numero, responsableId, companiaId };

export function aDinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new Error('La base devolvió un monto ilegible');
  return leido.valor;
}

/** La habitación de una reserva de la sede, aunque ya la haya soltado. */
export async function leerHabitacionDe(tx: Transaccion, reservaId: string): Promise<string | null> {
  const { rows } = await tx.execute<{ id: string }>(
    sql`SELECT habitacion_id AS id FROM estadias WHERE ${EN_SEDE} AND reserva_id = ${reservaId}`,
  );
  return rows[0]?.id ?? null;
}
