import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { HabitacionesVendibles } from '../../habitaciones';
import type { RepositorioEstadias } from '../aplicacion/puertos/estadias';
import { nochesSinServicio, tocaSinServicio } from '../dominio/fuera-de-servicio';
import type { Noches } from '../dominio/noches';
import type { Ocupacion } from '../dominio/otras-fechas';
import { apartadasEn } from './bloqueos-vivos';
import { dejadasEn, EN_SU_HABITACION } from './en-su-habitacion';

/** Lectura de las noches ocupadas de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005). */
export class RepositorioEstadiasPg implements RepositorioEstadias {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
  ) {}

  leer(contexto: ContextoEmpresa, noches: Noches, hoy: Fecha) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => ({
      tipos: await this.habitaciones.activas(compartir(tx)),
      ocupadas: await sinOfrecer(tx, this.habitaciones, noches, hoy),
    }));
  }

  ocupaciones(
    contexto: ContextoEmpresa,
    ventana: Noches,
    hoy: Fecha,
  ): Promise<readonly Ocupacion[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<Ocupacion & Record<string, unknown>>(sql`
        SELECT habitacion_id AS "habitacionId", ${EN_SU_HABITACION}::text AS entrada, salida::text FROM estadias
         WHERE ${EN_SEDE} AND ${enNoches(ventana)}
        UNION ALL
        SELECT d.habitacion_id, d.desde::text, d.hasta::text ${dejadasEn(ventana)}
        UNION ALL
        SELECT a.habitacion_id, b.entrada::text, b.salida::text ${apartadasEn(ventana, hoy)}`);
      const cerradas = await fueraDeServicio(tx, this.habitaciones, ventana, hoy);
      return [
        ...rows,
        ...cerradas.map((habitacionId) => ({ habitacionId, ...nochesSinServicio(hoy) })),
      ];
    });
  }
}

/** Ocupan de verdad: no las soltó una cancelación (#95). Sin &&: con RLS no usaría el índice (0018). */
const enNoches = ({ entrada, salida }: Noches) =>
  sql`salida > ${entrada} AND ${EN_SU_HABITACION} < ${salida} AND liberada_por IS NULL`;

async function ocupadasEn(
  tx: Transaccion,
  noches: Noches,
  hoy: Fecha,
): Promise<ReadonlySet<string>> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT habitacion_id AS id FROM estadias WHERE ${EN_SEDE} AND ${enNoches(noches)}
    UNION
    SELECT d.habitacion_id ${dejadasEn(noches)}
    UNION
    SELECT a.habitacion_id ${apartadasEn(noches, hoy)}`);
  return new Set(rows.map((e) => e.id));
}

const fueraDeServicio = async (
  tx: Transaccion,
  habitaciones: HabitacionesVendibles,
  noches: Noches,
  hoy: Fecha,
): Promise<readonly string[]> =>
  tocaSinServicio(noches, hoy) ? habitaciones.fueraDeServicio(compartir(tx)) : [];

/** Lo que no se puede ofrecer esas noches: vendido, apartado para un grupo (#93) o, si toca hoy, fuera de servicio (#81). */
export async function sinOfrecer(
  tx: Transaccion,
  habitaciones: HabitacionesVendibles,
  noches: Noches,
  hoy: Fecha,
): Promise<ReadonlySet<string>> {
  const ocupadas = await ocupadasEn(tx, noches, hoy);
  return new Set([...ocupadas, ...(await fueraDeServicio(tx, habitaciones, noches, hoy))]);
}
