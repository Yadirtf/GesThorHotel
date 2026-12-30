import { Dinero, type Fecha } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import {
  type LectorNochesVendidas,
  NOCHES_VENDIDAS,
  type NochesDelDia,
  type NochesVendidas,
} from '../aplicacion/puertos/noches-vendidas';
import { penalidadMaxima } from '../dominio/cancelacion';
import { MAXIMO_NOCHES } from '../dominio/errores-disponibilidad';
import { aDinero } from './leer-reservas-pg';

/**
 * Las estadías que pueden tocar esos días. Una no pasa de MAXIMO_NOCHES: con eso se entra por su índice y no se leen las
 * de todos los años.
 */
const enEsosDias = (desde: Fecha, hasta: Fecha) => sql`
  e.empresa_id = public.app_empresa_id() AND e.sede_id = public.app_sede_id()
  AND e.salida > ${desde} AND e.salida <= ${hasta}::date + ${MAXIMO_NOCHES}::int AND e.entrada <= ${hasta}`;
/** Las noches de esas estadías, por su llave. */
const SUS_NOCHES = sql`JOIN noches_reserva n
  ON n.empresa_id = e.empresa_id AND n.sede_id = e.sede_id AND n.reserva_id = e.reserva_id`;

export class NochesVendidasPg implements LectorNochesVendidas {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa, desde: Fecha, hasta: Fecha): Promise<NochesVendidas> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => ({
      dias: await leerDias(tx, desde, hasta),
      cobrosPorCancelar: await leerCobros(tx, desde, hasta),
      primera: await leerPrimera(tx),
    }));
  }
}

async function leerDias(tx: Transaccion, desde: Fecha, hasta: Fecha): Promise<NochesDelDia[]> {
  const { rows } = await tx.execute<{
    fecha: Fecha;
    vendidas: number;
    sinLlegada: number;
    ingreso: string;
  }>(sql`
    SELECT n.fecha::text, count(*)::int AS vendidas, sum(n.precio)::text AS ingreso,
           (count(*) FILTER (WHERE e.llegada_id IS NULL))::int AS "sinLlegada"
      FROM estadias e ${SUS_NOCHES}
     WHERE ${enEsosDias(desde, hasta)} AND e.liberada_por IS NULL AND n.fecha BETWEEN ${desde} AND ${hasta}
     GROUP BY n.fecha ORDER BY n.fecha`);
  return rows.map((dia) => ({ ...dia, ingreso: aDinero(dia.ingreso) }));
}

/** Lo anotado al cancelar se vuelve a acotar, como al cobrarlo (ADR-0017). */
async function leerCobros(tx: Transaccion, desde: Fecha, hasta: Fecha): Promise<Dinero> {
  const { rows } = await tx.execute<{ penalidad: string; total: string }>(sql`
    SELECT c.penalidad::text, sum(n.precio)::text AS total
      FROM estadias e ${SUS_NOCHES}
      JOIN cancelaciones c ON c.empresa_id = e.empresa_id AND c.sede_id = e.sede_id AND c.reserva_id = e.reserva_id
     WHERE ${enEsosDias(desde, hasta)} AND e.liberada_por IS NOT NULL AND e.entrada >= ${desde}
       AND c.penalidad > 0
     GROUP BY c.reserva_id, c.penalidad`);
  return rows.reduce((suma, fila) => {
    const [penalidad, maxima] = [aDinero(fila.penalidad), penalidadMaxima(aDinero(fila.total))];
    return suma.sumar(penalidad.esMayorQue(maxima) ? maxima : penalidad);
  }, Dinero.cero());
}

/** La primera noche es la entrada: la base exige que cada estadía tenga las suyas. */
async function leerPrimera(tx: Transaccion): Promise<Fecha | null> {
  const { rows } = await tx.execute<{ fecha: Fecha | null }>(
    sql`SELECT min(entrada)::text AS fecha FROM estadias WHERE ${EN_SEDE} AND liberada_por IS NULL`,
  );
  return rows[0]?.fecha ?? null;
}

export const PROVEEDOR_NOCHES_VENDIDAS: Provider = {
  provide: NOCHES_VENDIDAS,
  inject: [EJECUTOR_EMPRESA],
  useFactory: (ejecutor: EjecutorEmpresa | null): LectorNochesVendidas =>
    ejecutor
      ? new NochesVendidasPg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};
