import type { Fecha } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { TransaccionAbierta } from '../../../compartido/aplicacion/puertos/transaccion-abierta';
import { traducirChoques } from '../../../compartido/infraestructura/base-datos/choques';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { HABITACIONES_VENDIBLES, type HabitacionesVendibles } from '../../habitaciones';
import {
  CIERRE_DE_ESTADIA,
  type CierreDeEstadia,
  type HabitacionQueSeDeja,
} from '../aplicacion/puertos/cierre-de-estadia';
import { dejaDeValer, estaLimpia } from '../dominio/llegada';

/** El check-out en PostgreSQL, con gesthor_app y RLS (#102, ADR-0035). */
export class CierreDeEstadiaPg implements CierreDeEstadia {
  constructor(private readonly habitaciones: HabitacionesVendibles) {}

  async reservaDe(abierta: TransaccionAbierta, salidaId: string): Promise<string | null> {
    const { rows } = await recibir(abierta).execute<{ id: string }>(
      sql`SELECT reserva_id AS id FROM salidas WHERE ${EN_SEDE} AND id = ${salidaId}`,
    );
    return rows[0]?.id ?? null;
  }

  async cerrar(abierta: TransaccionAbierta, reservaId: string, salidaId: string) {
    const tx = recibir(abierta);
    const { rows } = await traducirChoques(
      tx.execute<{ registradaEn: string }>(sql`
        INSERT INTO salidas (empresa_id, sede_id, id, reserva_id)
        VALUES (${LLAVE_SEDE}, ${salidaId}, ${reservaId})
        RETURNING to_char(registrada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "registradaEn"`),
      { salidas_pkey: 'salida.id_en_uso' },
    );
    const [fila] = rows;
    if (!fila) throw new Error('La salida no se registró');
    await senalar(tx, reservaId, salidaId);
    const suya = await leerHabitacion(tx, reservaId);
    // Una salida anotada tarde: si ya entró otra persona, la limpieza es la suya; y si ya la limpiaron, sigue lista.
    const intacta = suya.ocupada || (await this.limpiaronDespues(abierta, suya));
    const habitacion = await this.dejar(abierta, suya.habitacionId, !intacta);
    return { ...habitacion, cierre: { salidaId, registradaEn: new Date(fila.registradaEn) } };
  }

  async acortar(abierta: TransaccionAbierta, reservaId: string, salida: Fecha): Promise<void> {
    const tx = recibir(abierta);
    const { rowCount } = await tx.execute(sql`
      UPDATE estadias SET salida = ${salida}, version = version + 1
       WHERE ${EN_SEDE} AND reserva_id = ${reservaId} AND salida > ${salida}`);
    if (rowCount !== 1) throw new Error('La estadía no se acortó');
    await tx.execute(sql`
      DELETE FROM noches_reserva
       WHERE ${EN_SEDE} AND reserva_id = ${reservaId} AND fecha >= ${salida}`);
  }

  async reabrir(
    abierta: TransaccionAbierta,
    reservaId: string,
  ): Promise<HabitacionQueSeDeja | null> {
    const tx = recibir(abierta);
    const { habitacionId, ocupada } = await leerHabitacion(tx, reservaId);
    if (ocupada) return null;
    await senalar(tx, reservaId, null);
    return this.dejar(abierta, habitacionId, true);
  }

  private async limpiaronDespues(
    abierta: TransaccionAbierta,
    { habitacionId, salida, atrasada }: EnSuHabitacion,
  ): Promise<boolean> {
    if (!atrasada) return false;
    const marca = (await this.habitaciones.marcas(abierta, [habitacionId])).get(habitacionId);
    const desde = marca && estaLimpia(marca) ? dejaDeValer(marca) : null;
    return desde !== null && salida < desde;
  }

  private async dejar(
    abierta: TransaccionAbierta,
    habitacionId: string,
    ensuciar: boolean,
  ): Promise<HabitacionQueSeDeja> {
    const sucia = ensuciar ? await this.habitaciones.ensuciar(abierta, habitacionId) : null;
    return {
      habitacionId,
      numero: sucia?.numero ?? (await this.habitaciones.numero(abierta, habitacionId)),
      anterior: sucia?.anterior ?? null,
    };
  }
}

interface EnSuHabitacion extends Record<string, unknown> {
  readonly habitacionId: string;
  readonly salida: Fecha;
  /** Se iba otro día. */
  readonly atrasada: boolean;
  /** Alguien que llegó después está adentro. */
  readonly ocupada: boolean;
}

async function leerHabitacion(tx: Transaccion, reservaId: string): Promise<EnSuHabitacion> {
  const { rows } = await tx.execute<EnSuHabitacion>(sql`
    SELECT e.habitacion_id AS "habitacionId", e.salida::text AS salida,
           e.salida < public.hoy_en_hotel() AS atrasada,
           EXISTS (SELECT 1 FROM estadias o
                    WHERE o.empresa_id = e.empresa_id AND o.sede_id = e.sede_id
                      AND o.habitacion_id = e.habitacion_id AND o.reserva_id <> e.reserva_id
                      AND coalesce(o.habitacion_desde, o.entrada) BETWEEN e.salida AND public.hoy_en_hotel()
                      AND o.salida >= public.hoy_en_hotel() AND o.liberada_por IS NULL
                      AND o.llegada_id IS NOT NULL AND o.salida_id IS NULL) AS ocupada
      FROM estadias e
     WHERE e.empresa_id = public.app_empresa_id() AND e.sede_id = public.app_sede_id()
       AND e.reserva_id = ${reservaId}`);
  const [fila] = rows;
  if (!fila) throw new Error('La reserva no tiene su estadía');
  return fila;
}

async function senalar(tx: Transaccion, reservaId: string, salidaId: string | null): Promise<void> {
  const { rowCount } = await tx.execute(sql`
    UPDATE estadias SET salida_id = ${salidaId}, version = version + 1
     WHERE ${EN_SEDE} AND reserva_id = ${reservaId}`);
  if (rowCount !== 1) throw new Error('La estadía no guardó la salida');
}

export const PROVEEDOR_CIERRE_DE_ESTADIA: Provider = {
  provide: CIERRE_DE_ESTADIA,
  inject: [HABITACIONES_VENDIBLES],
  useFactory: (habitaciones: HabitacionesVendibles) => new CierreDeEstadiaPg(habitaciones),
};
