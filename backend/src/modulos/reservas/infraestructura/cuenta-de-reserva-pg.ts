import type { Fecha } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { tomarTurno } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import {
  CUENTA_DE_RESERVA,
  type CuentaDeReserva,
  type CuentaReservada,
} from '../aplicacion/puertos/cuenta-de-reserva';
import { firmeDesde, penalidadMaxima } from '../dominio/cancelacion';
import { type NocheVendida, quienSeAloja, type Reserva } from '../dominio/reserva';
import { aDinero, leerReserva } from './leer-reservas-pg';
import { leerPorLlegar } from './reservas-por-llegar-pg';
import { TURNO_RESERVAS } from './turno-de-reservas';

export const cuentaDeReservaPg: CuentaDeReserva = {
  leer: (abierta, reservaId) => leer(recibir(abierta), reservaId),
  porLlegar: (abierta, hoy) => leerPorLlegar(recibir(abierta), hoy),
  async retener(abierta, contexto, reservaId) {
    const tx = recibir(abierta);
    await tomarTurno(tx, TURNO_RESERVAS, contexto);
    return leer(tx, reservaId);
  },
};

async function leer(tx: Transaccion, reservaId: string): Promise<CuentaReservada | null> {
  const reserva = await leerReserva(tx, reservaId);
  if (!reserva) return null;
  const { numero, entrada, salida } = reserva;
  return {
    ...{ reservaId, numero, entrada, salida },
    huespedId: quienSeAloja(reserva),
    companiaId: reserva.grupo ? reserva.grupo.companiaId : reserva.companiaId,
    firmeDesde: firmeDesde(reserva),
    noches: await leerNoches(tx, reservaId),
    version: await leerVersion(tx, reservaId),
    cancelacion: cancelacionDe(reserva),
    ...{ primeraNoche: reserva.llegada?.primeraNoche ?? null, cierre: reserva.cierre },
  };
}

async function leerVersion(tx: Transaccion, reservaId: string): Promise<number> {
  const { rows } = await tx.execute<{ version: number }>(
    sql`SELECT version FROM estadias WHERE ${EN_SEDE} AND reserva_id = ${reservaId}`,
  );
  if (!rows[0]) throw new Error('La reserva no tiene su estadía');
  return rows[0].version;
}

export async function leerNoches(
  tx: Transaccion,
  reservaId: string,
): Promise<readonly NocheVendida[]> {
  const { rows } = await tx.execute<{ fecha: Fecha; precio: string }>(sql`
    SELECT fecha::text, precio::text FROM noches_reserva
     WHERE ${EN_SEDE} AND reserva_id = ${reservaId} ORDER BY fecha`);
  return rows.map(({ fecha, precio }) => ({ fecha, precio: aDinero(precio) }));
}

/** Lo anotado al cancelar se vuelve a acotar antes de cobrarlo (ADR-0017). */
function cancelacionDe({ cancelacion, total }: Reserva): Reserva['cancelacion'] {
  if (!cancelacion) return null;
  const maxima = penalidadMaxima(total);
  return cancelacion.penalidad.esMayorQue(maxima)
    ? { ...cancelacion, penalidad: maxima }
    : cancelacion;
}

export const PROVEEDOR_CUENTA_DE_RESERVA: Provider = {
  provide: CUENTA_DE_RESERVA,
  useValue: cuentaDeReservaPg,
};
