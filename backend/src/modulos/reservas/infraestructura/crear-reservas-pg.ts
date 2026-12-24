import { sql } from 'drizzle-orm';
import {
  type Choques,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { ReservaNueva, ReservasCreadas } from '../aplicacion/puertos/reservas';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { fijarPoliticaVigente } from './politicas-pg';

const PRIMER_NUMERO = 1001;

/** Con el turno tomado casi nunca pasan: son el respaldo de la base. */
export type ChoqueAlVender = 'agotada' | 'id_en_uso' | 'grupo_en_uso' | 'huesped' | 'compania';
const RESERVA: Choques<ChoqueAlVender> = {
  reservas_pkey: 'id_en_uso',
  reservas_huesped: 'huesped',
};
const ESTADIA: Choques<ChoqueAlVender> = { estadias_sin_cruces: 'agotada' };
export const ERRORES_AL_VENDER: Readonly<Record<ChoqueAlVender, ErrorReserva>> = {
  agotada: errorDisponibilidad('disponibilidad.agotada'),
  id_en_uso: errorReserva('reserva.id_en_uso'),
  grupo_en_uso: errorReserva('grupo.id_en_uso'),
  huesped: errorReserva('reserva.huesped_no_disponible'),
  compania: errorReserva('reserva.compania_no_disponible'),
};

const columna = <T>(filas: readonly T[]) => sql.param(filas);

/**
 * Todas en tres sentencias, sin importar cuántas sean. Con el turno de reservas tomado: dos ventas no leen el mismo
 * último número (ADR-0017).
 */
export async function crearReservas(
  tx: Transaccion,
  reservas: readonly ReservaNueva[],
  grupoId: string | null,
): Promise<ReservasCreadas> {
  const { numero: politica } = await fijarPoliticaVigente(tx);
  const ids = reservas.map((r) => r.reservaId);
  const { rows } = await traducirChoques(
    tx.execute<{ id: string; numero: number }>(sql`
      INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, huesped_id, politica,
                            plan_id, no_reembolsable_desde, grupo_id, compania_id)
      SELECT ${LLAVE_SEDE}, n.id,
             (coalesce((SELECT max(numero) + 1 FROM reservas WHERE ${EN_SEDE}), ${PRIMER_NUMERO})
               + n.orden - 1)::integer,
             n.tipo_id, n.personas, n.huesped_id, ${politica}, n.plan_id, n.desde, ${grupoId}::uuid, n.compania_id
        FROM unnest(${columna(ids)}::uuid[],
                    ${columna(reservas.map((r) => r.tipoId))}::uuid[],
                    ${columna(reservas.map((r) => r.personas))}::smallint[],
                    ${columna(reservas.map((r) => r.huespedId))}::uuid[],
                    ${columna(reservas.map((r) => r.planId))}::uuid[],
                    ${columna(reservas.map((r) => r.noReembolsableDesde))}::date[],
                    ${columna(reservas.map((r) => r.companiaId))}::uuid[])
             WITH ORDINALITY AS n (id, tipo_id, personas, huesped_id, plan_id, desde, compania_id, orden)
      RETURNING id, numero`),
    RESERVA,
  );
  await traducirChoques(
    tx.execute(sql`
      INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
      SELECT ${LLAVE_SEDE}, gen_random_uuid(), n.habitacion_id, n.entrada, n.salida, n.reserva_id
        FROM unnest(${columna(reservas.map((r) => r.habitacionId))}::uuid[],
                    ${columna(reservas.map((r) => r.entrada))}::date[],
                    ${columna(reservas.map((r) => r.salida))}::date[],
                    ${columna(ids)}::uuid[]) AS n (habitacion_id, entrada, salida, reserva_id)`),
    ESTADIA,
  );
  const noches = reservas.flatMap((r) => r.noches.map((n) => ({ ...n, reservaId: r.reservaId })));
  await tx.execute(sql`
    INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
    SELECT ${LLAVE_SEDE}, n.reserva_id, n.fecha, n.precio
      FROM unnest(${columna(noches.map((n) => n.reservaId))}::uuid[],
                  ${columna(noches.map((n) => n.fecha))}::date[],
                  ${columna(noches.map((n) => n.precio.aTexto()))}::numeric[]) AS n (reserva_id, fecha, precio)`);
  return { numeros: new Map(rows.map((f) => [f.id, f.numero])), politica };
}
