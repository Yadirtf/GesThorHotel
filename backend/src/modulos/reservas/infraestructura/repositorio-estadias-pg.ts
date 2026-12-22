import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { HabitacionesVendibles } from '../../habitaciones';
import type { RepositorioEstadias } from '../aplicacion/puertos/estadias';
import type { Noches } from '../dominio/noches';
import type { Ocupacion } from '../dominio/otras-fechas';

/** Lectura de las noches ocupadas de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005). */
export class RepositorioEstadiasPg implements RepositorioEstadias {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
  ) {}

  leer(contexto: ContextoEmpresa, noches: Noches) {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => ({
      tipos: await this.habitaciones.activas(compartir(tx)),
      ocupadas: await ocupadasEn(tx, noches),
    }));
  }

  ocupaciones(contexto: ContextoEmpresa, ventana: Noches): Promise<readonly Ocupacion[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<Ocupacion & Record<string, unknown>>(sql`
        SELECT habitacion_id AS "habitacionId", entrada::text, salida::text FROM estadias
         WHERE ${EN_SEDE} AND ${enNoches(ventana)}`);
      return rows;
    });
  }
}

/** Ocupan de verdad: no las soltó una cancelación (#95). Sin &&: con RLS no usaría el índice (0018). */
const enNoches = ({ entrada, salida }: Noches) =>
  sql`salida > ${entrada} AND entrada < ${salida} AND liberada_por IS NULL`;

export async function ocupadasEn(tx: Transaccion, noches: Noches): Promise<ReadonlySet<string>> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT DISTINCT habitacion_id AS id FROM estadias WHERE ${EN_SEDE} AND ${enNoches(noches)}`);
  return new Set(rows.map((e) => e.id));
}
